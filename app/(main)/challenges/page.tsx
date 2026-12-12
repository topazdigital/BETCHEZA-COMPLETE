'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import Image from 'next/image';
import Link from 'next/link';
import { useAuth } from '@/contexts/auth-context';
import { useAuthModal } from '@/contexts/auth-modal-context';
import { useUserSettings } from '@/contexts/user-settings-context';
import { formatTime, formatDate, isToday, isTomorrow, getBrowserTimezone } from '@/lib/utils/timezone';
import { pickOptionsForSport, resolvePickOdds, maxPoints, parsePicks, pickOutcome } from '@/lib/challenge-picks';
import type { PickSelection, PickOption } from '@/lib/challenge-picks';
import { isPushSupported, ensurePushSubscribed } from '@/lib/push-client';

// ─── Types ────────────────────────────────────────────────────────────────────

interface MatchOdds { home: number; draw: number; away: number }

interface MatchOption {
  id: string; homeTeam: string; awayTeam: string;
  homeLogo: string | null; awayLogo: string | null;
  league: string; sport: string; sportName: string;
  kickoff: string | null; status: string;
  homeScore: number | null; awayScore: number | null;
  odds?: MatchOdds;
}

interface Participant {
  userId: number; username: string; displayName: string;
  avatar: string | null; tips: number; won: number; lost: number;
  streak: number; roi: number; isFake: boolean;
}

interface Challenge {
  id: number; matchId: string;
  matchHomeTeam: string; matchAwayTeam: string;
  matchHomeLogo: string | null; matchAwayLogo: string | null;
  matchLeague: string; matchSport: string;
  matchKickoff: string | null; matchStatus: string;
  challengerId: number; challengedId: number | null;
  challengerPick: string; challengedPick: string | null;
  challengerPicks: PickSelection[]; challengedPicks: PickSelection[];
  stakeKes: number; platformFeePct: number;
  status: string; escrowStatus: string;
  isFake: boolean; winnerId: number | null;
  drawRefunded: boolean; isPublic: boolean; watchers: number;
  challengerVotes: number; opponentVotes: number;
  challenger: Participant | null; challenged: Participant | null;
  createdAt: string; updatedAt: string;
}

interface LiveMatchData {
  homeScore: number | null; awayScore: number | null;
  status: string; minute: number | null; odds: MatchOdds | null;
}

const fetcher = (url: string) => fetch(url).then(r => r.json());

// ─── SSE Live-Points Hook ─────────────────────────────────────────────────────

function useLiveStream(matchIds: string[], onAllFinished?: () => void): Record<string, LiveMatchData> {
  const [liveMap, setLiveMap] = useState<Record<string, LiveMatchData>>({});
  const idsKey = matchIds.join(',');
  const onAllFinishedRef = useRef(onAllFinished);
  onAllFinishedRef.current = onAllFinished;

  useEffect(() => {
    if (!idsKey) return;
    const url = `/api/challenges/points-stream?matchIds=${encodeURIComponent(idsKey)}`;
    let es: EventSource;
    try {
      es = new EventSource(url);
      es.onmessage = (e) => {
        try {
          const payload = JSON.parse(e.data as string) as {
            data?: Record<string, LiveMatchData>;
            finished?: boolean;
            needsRefresh?: boolean;
          };
          if (payload.data) setLiveMap(prev => ({ ...prev, ...payload.data }));
          if (payload.finished || payload.needsRefresh) {
            // Challenges need to be re-fetched — matches finished, settlement triggered
            onAllFinishedRef.current?.();
            es.close();
          }
        } catch { /* ignore parse errors */ }
      };
      es.onerror = () => { try { es.close(); } catch { /* ignore */ } };
    } catch { /* SSE not supported or blocked */ }
    return () => { try { es?.close(); } catch { /* ignore */ } };
  // idsKey is a stable primitive dep — reconnect only when match set changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  return liveMap;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

// MySQL DATETIME columns come back as "YYYY-MM-DD HH:mm:ss" (no TZ).
// We store them as UTC, so append 'Z' to force UTC interpretation in all browsers.
function parseKickoff(iso: string | null): Date | null {
  if (!iso) return null;
  const s = iso.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) return new Date(s.replace(' ', 'T') + 'Z');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(s)) return new Date(s + 'Z');
  return new Date(s);
}

function formatKickoff(iso: string | null, timezone = 'Africa/Nairobi'): string {
  if (!iso) return 'TBD';
  try {
    const d = parseKickoff(iso)!;
    const dayLabel = isToday(d, timezone) ? 'Today' : isTomorrow(d, timezone) ? 'Tomorrow' : formatDate(d, timezone);
    return `${dayLabel}, ${formatTime(d, timezone)}`;
  } catch { return iso; }
}

// A match can run for hours, but after this window it cannot still be live.
// Old battles that never got a result must not show as live or upcoming.
const MATCH_STALE_MS = 6 * 60 * 60 * 1000;
const NO_KICKOFF_STALE_MS = 24 * 60 * 60 * 1000;

function challengeIsStale(c: Challenge, now = Date.now()): boolean {
  if (c.status !== 'active' && c.status !== 'pending') return false;
  const kickoff = parseKickoff(c.matchKickoff);
  const anchor = kickoff ? kickoff.getTime() : new Date(c.createdAt).getTime();
  if (!anchor || Number.isNaN(anchor)) return false;
  return now - anchor > (kickoff ? MATCH_STALE_MS : NO_KICKOFF_STALE_MS);
}

function countdown(iso: string | null): string {
  if (!iso) return '';
  const d = parseKickoff(iso);
  if (!d) return '';
  const diff = d.getTime() - Date.now();
  if (diff <= -MATCH_STALE_MS) return 'Ended';
  if (diff <= -60 * 1000) return 'In progress'; // 1+ min past kickoff → in progress
  if (diff <= 0) return 'Kick-off!';
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  if (h > 48) return `in ${Math.floor(h / 24)}d`;
  if (h > 0) return `in ${h}h ${m}m`;
  return `in ${m}m`;
}

function isMatchFinished(status: string): boolean {
  return ['finished', 'final', 'ft', 'full-time', 'complete', 'completed', 'ended'].includes((status || '').toLowerCase());
}

function isMatchLive(status: string): boolean {
  return ['live', 'halftime', 'extra_time', 'inprogress', '1h', '2h', 'ht'].some(s =>
    (status || '').toLowerCase().includes(s));
}

function calcLivePoints(picks: PickSelection[], homeScore: number | null, awayScore: number | null): number {
  if (homeScore === null || awayScore === null) return 0;
  return picks.reduce((sum, p) => sum + (pickOutcome(p.pick, homeScore, awayScore) === 'winning' ? p.odds : 0), 0);
}

// ─── Team Logo ────────────────────────────────────────────────────────────────

function TeamLogo({ src, name, size = 28 }: { src: string | null; name: string; size?: number }) {
  const [err, setErr] = useState(false);
  if (!src || err) {
    return (
      <div className="rounded-full bg-muted flex items-center justify-center font-bold text-foreground shrink-0"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}>
        {name.slice(0, 2).toUpperCase()}
      </div>
    );
  }
  return <Image src={src} alt={name} width={size} height={size}
    className="rounded-full object-contain shrink-0 bg-muted"
    style={{ width: size, height: size }} onError={() => setErr(true)} unoptimized />;
}

function Avatar({ src, name, size = 28 }: { src: string | null; name: string; size?: number }) {
  const [err, setErr] = useState(false);
  if (!src || err) {
    return (
      <div className="rounded-full bg-primary/20 flex items-center justify-center font-bold text-primary shrink-0"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>
        {name.slice(0, 2).toUpperCase()}
      </div>
    );
  }
  return <Image src={src} alt={name} width={size} height={size}
    className="rounded-full object-cover shrink-0"
    style={{ width: size, height: size }} onError={() => setErr(true)} unoptimized />;
}

// ─── Multi-Pick Selector ──────────────────────────────────────────────────────

function PickSelector({
  sport, matchOdds, selectedPicks, onChange, maxPicks = 5,
}: {
  sport: string;
  matchOdds: MatchOdds | null;
  selectedPicks: PickSelection[];
  onChange: (picks: PickSelection[]) => void;
  maxPicks?: number;
}) {
  const options: PickOption[] = useMemo(() => pickOptionsForSport(sport), [sport]);
  const grouped = useMemo(() => options.reduce<Record<string, PickOption[]>>((acc, o) => {
    (acc[o.group] = acc[o.group] || []).push(o); return acc;
  }, {}), [options]);

  const togglePick = (option: PickOption) => {
    const odds = resolvePickOdds(option.value, matchOdds, option.defaultOdds);
    const already = selectedPicks.findIndex(p => p.pick === option.value);
    if (already >= 0) {
      onChange(selectedPicks.filter((_, i) => i !== already));
    } else if (selectedPicks.length < maxPicks) {
      onChange([...selectedPicks, { pick: option.value, odds, group: option.group }]);
    }
  };

  const totalOdds = maxPoints(selectedPicks);

  return (
    <div>
      {selectedPicks.length > 0 && (
        <div className="mb-3 p-3 rounded-xl bg-primary/5 border border-primary/20">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-primary">Your picks ({selectedPicks.length}/{maxPicks})</span>
            <span className="text-sm font-bold text-yellow-500">{totalOdds.toFixed(2)} pts max</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selectedPicks.map(p => (
              <button key={p.pick} onClick={() => onChange(selectedPicks.filter(x => x.pick !== p.pick))}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/15 border border-primary/30 text-xs font-medium text-primary hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400 transition-colors">
                <span>{p.pick}</span>
                <span className="text-yellow-500 font-bold">@{p.odds.toFixed(2)}</span>
                <span className="ml-0.5 opacity-60">×</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {Object.entries(grouped).map(([group, opts]) => (
        <div key={group} className="mb-3">
          <div className="text-xs text-muted-foreground mb-1.5 font-semibold uppercase tracking-wide">{group}</div>
          <div className="flex flex-wrap gap-2">
            {opts.map(opt => {
              const odds = resolvePickOdds(opt.value, matchOdds, opt.defaultOdds);
              const isSelected = selectedPicks.some(p => p.pick === opt.value);
              const canAdd = selectedPicks.length < maxPicks || isSelected;
              return (
                <button key={opt.value} onClick={() => canAdd && togglePick(opt)}
                  disabled={!canAdd && !isSelected}
                  className={`px-3 py-1.5 rounded-lg border text-sm font-medium transition-all flex flex-col items-center leading-tight min-w-[76px] ${
                    isSelected
                      ? 'bg-primary border-primary text-primary-foreground shadow-lg shadow-primary/25'
                      : canAdd
                        ? 'bg-muted border-border text-foreground hover:border-primary/50 hover:bg-muted/80'
                        : 'opacity-30 cursor-not-allowed bg-muted border-border text-muted-foreground'
                  }`}>
                  <span>{opt.label}</span>
                  <span className={`text-xs font-bold mt-0.5 ${isSelected ? 'text-primary-foreground/80' : 'text-yellow-500'}`}>
                    @{odds.toFixed(2)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {selectedPicks.length === 0 && (
        <p className="text-xs text-muted-foreground mt-1">Select up to {maxPicks} predictions — each correct pick scores its odds as points.</p>
      )}
    </div>
  );
}

// ─── Points Bar (SVG visualization) ──────────────────────────────────────────

function PointsBar({
  challengerPicks, challengedPicks,
  homeScore, awayScore,
  challengerName, challengedName,
  live, finished, winnerId, challengerId,
}: {
  challengerPicks: PickSelection[]; challengedPicks: PickSelection[];
  homeScore: number | null; awayScore: number | null;
  challengerName: string; challengedName: string;
  live: boolean; finished: boolean; winnerId?: number | null; challengerId?: number;
}) {
  const [flash, setFlash] = useState(false);
  const prevScoreRef = useRef<string | null>(null);
  const cPts = calcLivePoints(challengerPicks, homeScore, awayScore);
  const oPts = calcLivePoints(challengedPicks, homeScore, awayScore);

  useEffect(() => {
    const key = `${homeScore}-${awayScore}`;
    if (prevScoreRef.current !== null && prevScoreRef.current !== key) {
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 800);
      return () => clearTimeout(t);
    }
    prevScoreRef.current = key;
  }, [homeScore, awayScore]);

  // Never show points before the match has actually started
  if (!live && !finished) return null;
  // No score data available
  if (homeScore === null) return null;

  const total = Math.max(cPts + oPts, 0.01);
  const cPct = (cPts / total) * 100;
  const oPct = (oPts / total) * 100;

  // When settled with a tiebreaker winner, respect the decided winner even when pts are equal
  const settledWinner = finished && winnerId != null
    ? (winnerId === challengerId ? 'challenger' : 'opponent')
    : null;
  const leading = settledWinner ?? (cPts > oPts ? 'challenger' : oPts > cPts ? 'opponent' : 'tie');

  return (
    <div className={flash ? 'animate-pulse' : ''}>
      <div className="flex justify-between items-center text-xs mb-1.5">
        <span className="font-bold tabular-nums text-green-400">
          {challengerName.split(' ')[0]}: {cPts.toFixed(2)} pts
        </span>
        {leading !== 'tie' ? (
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${finished ? 'bg-green-500/20 text-green-400' : 'bg-yellow-500/10 text-yellow-400'}`}>
            {finished ? '🏆 Won' : '⚡ Leading'}
          </span>
        ) : (
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-yellow-500/10 text-yellow-400">
            {finished ? '🤝 Draw' : '⚖️ Tied'}
          </span>
        )}
        <span className="font-bold tabular-nums text-orange-400">
          {oPts.toFixed(2)} pts · {challengedName.split(' ')[0]}
        </span>
      </div>
      <div className="h-2.5 rounded-full bg-muted flex overflow-hidden relative">
        <div className="h-full bg-green-500 transition-all duration-700" style={{ width: `${Math.max(cPct, cPts > 0 ? 3 : 0)}%` }} />
        <div className="h-full bg-orange-500 transition-all duration-700" style={{ width: `${Math.max(oPct, oPts > 0 ? 3 : 0)}%` }} />
      </div>
      {!finished && (
        <p className="text-xs text-muted-foreground mt-1 text-center">
          {leading === 'tie' ? 'Equal points — match in progress' :
            leading === 'challenger' ? `${challengerName.split(' ')[0]} leads by ${(cPts - oPts).toFixed(2)} pts` :
            `${challengedName.split(' ')[0]} leads by ${(oPts - cPts).toFixed(2)} pts`}
        </p>
      )}
    </div>
  );
}

// ─── Picks List (for inside card) ────────────────────────────────────────────

function PicksList({
  picks, homeScore, awayScore, finished, live,
}: {
  picks: PickSelection[];
  homeScore: number | null;
  awayScore: number | null;
  finished: boolean;
  live: boolean;
}) {
  if (!picks.length) return <span className="text-xs text-muted-foreground italic">No picks yet</span>;
  return (
    <div className="space-y-1">
      {picks.map((p, i) => {
        const outcome = (live || finished) ? pickOutcome(p.pick, homeScore, awayScore) : 'pending';
        return (
          <div key={i} className={`flex items-center gap-1.5 text-xs rounded-lg px-2 py-1.5 ${
            outcome === 'winning' ? 'bg-green-500/10 border border-green-500/20' :
            outcome === 'losing' ? 'bg-red-500/10 border border-red-500/20' :
            'bg-muted/50 border border-border/40'
          }`}>
            <span className={`shrink-0 text-sm leading-none ${
              outcome === 'winning' ? 'text-green-400' :
              outcome === 'losing' ? 'text-red-400' :
              'text-muted-foreground'
            }`}>
              {outcome === 'winning' ? (finished ? '✓' : '↑') :
               outcome === 'losing' ? (finished ? '✗' : '↓') : '○'}
            </span>
            <span className="flex-1 font-medium text-foreground">{p.pick}</span>
            <span className="font-bold text-yellow-500 tabular-nums">@{p.odds.toFixed(2)}</span>
            {outcome === 'winning' && (
              <span className={`font-bold tabular-nums ${finished ? 'text-green-400' : 'text-green-400/70'}`}>
                +{p.odds.toFixed(2)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Community Vote Bar ───────────────────────────────────────────────────────

function VoteBar({ challengerVotes, opponentVotes, challengerName, opponentName }: {
  challengerVotes: number; opponentVotes: number;
  challengerName: string; opponentName: string;
}) {
  const total = challengerVotes + opponentVotes;
  if (total === 0) return null;
  const cPct = Math.round((challengerVotes / total) * 100);
  return (
    <div className="mt-3 pt-3 border-t border-border/40">
      <div className="flex justify-between text-xs text-muted-foreground mb-1">
        <span className="font-medium text-blue-400">{cPct}% {challengerName.split(' ')[0]}</span>
        <span>{total} community votes</span>
        <span className="font-medium text-purple-400">{challengerName.split(' ')[0] !== opponentName.split(' ')[0] ? opponentName.split(' ')[0] : 'Opponent'} {100 - cPct}%</span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden flex bg-muted">
        <div className="h-full bg-blue-500 transition-all duration-700" style={{ width: `${cPct}%` }} />
        <div className="h-full bg-purple-500 transition-all duration-700" style={{ width: `${100 - cPct}%` }} />
      </div>
    </div>
  );
}

// ─── Watch Button ─────────────────────────────────────────────────────────────

function WatchButton({ challengeId, initialWatchers }: { challengeId: number; initialWatchers: number }) {
  const [watching, setWatching] = useState(false);
  const [count, setCount] = useState(initialWatchers);
  const [busy, setBusy] = useState(false);
  const key = `watched_${challengeId}`;
  useEffect(() => { setWatching(!!localStorage.getItem(key)); }, [key]);

  async function toggle() {
    if (watching || busy) return;
    setBusy(true);
    try {
      await fetch(`/api/challenges/${challengeId}/watch`, { method: 'POST' });
      setCount(c => c + 1); setWatching(true); localStorage.setItem(key, '1');
      if (isPushSupported()) await ensurePushSubscribed({ topics: [`challenge_${challengeId}`, 'challenge_results'] });
    } catch { /* ignore */ } finally { setBusy(false); }
  }

  return (
    <button onClick={toggle} disabled={watching || busy}
      className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium transition-colors border ${watching ? 'border-purple-500/40 bg-purple-500/10 text-purple-400 cursor-default' : 'border-border bg-muted/60 text-muted-foreground hover:border-primary/50 hover:text-foreground'}`}>
      <span>👁</span><span>{watching ? 'Watching' : 'Watch'}{count > 0 ? ` · ${count}` : ''}</span>
    </button>
  );
}

// ─── Match Search (used inside Create modal) ──────────────────────────────────

function MatchSearch({ onSelect }: { onSelect: (m: MatchOption) => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(true);
  const [results, setResults] = useState<MatchOption[]>([]);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wrap = useRef<HTMLDivElement>(null);

  const search = useCallback(async (query: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/challenges/match-search?q=${encodeURIComponent(query)}&limit=14`);
      const data = await res.json() as { matches: MatchOption[] };
      setResults(data.matches || []);
    } catch { setResults([]); } finally { setLoading(false); }
  }, []);

  useEffect(() => { search(''); }, [search]);
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => search(q), q ? 300 : 0);
  }, [q, search]);

  return (
    <div ref={wrap}>
      <input type="text" placeholder="Search team or league…" value={q}
        onChange={e => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        className="w-full px-3 py-2.5 rounded-lg bg-muted border border-border text-foreground placeholder-muted-foreground text-sm focus:outline-none focus:border-primary transition-colors" />
      {open && (
        <div className="mt-1 w-full max-h-56 overflow-y-auto rounded-xl border border-border bg-card shadow-xl">
          {loading && <div className="p-3 text-center text-muted-foreground text-sm">Searching…</div>}
          {!loading && results.length === 0 && <div className="p-3 text-center text-muted-foreground text-sm">No matches with odds found</div>}
          {results.map(m => (
            <button key={m.id} onClick={() => { onSelect(m); setQ(`${m.homeTeam} vs ${m.awayTeam}`); setOpen(false); }}
              className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-muted transition-colors text-left border-b border-border/40 last:border-0">
              <TeamLogo src={m.homeLogo} name={m.homeTeam} size={22} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-foreground truncate">{m.homeTeam} <span className="text-muted-foreground">vs</span> {m.awayTeam}</div>
                <div className="text-xs text-muted-foreground truncate">{m.league} · {formatKickoff(m.kickoff)}</div>
              </div>
              <TeamLogo src={m.awayLogo} name={m.awayTeam} size={22} />
              {m.odds && <span className="text-xs text-muted-foreground shrink-0 hidden sm:block">{m.odds.home.toFixed(2)}/{m.odds.draw > 1 ? m.odds.draw.toFixed(2) + '/' : ''}{m.odds.away.toFixed(2)}</span>}
              {m.status === 'live' && <span className="text-xs font-bold text-red-400 animate-pulse shrink-0">LIVE</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Create Modal ─────────────────────────────────────────────────────────────

const STAKES = [0, 200, 500, 1000, 2000, 5000];

function CreateModal({ onClose, onCreated, prefillOpponentId }: {
  onClose: () => void; onCreated: () => void; prefillOpponentId?: number;
}) {
  const [step, setStep] = useState<'match' | 'picks' | 'stake'>(prefillOpponentId ? 'match' : 'match');
  const [match, setMatch] = useState<MatchOption | null>(null);
  const [picks, setPicks] = useState<PickSelection[]>([]);
  const [stakeKes, setStakeKes] = useState(500);
  const [isPublic, setIsPublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const totalOdds = maxPoints(picks);
  const payout = Math.round(stakeKes * 2 * 0.9);

  async function handleSubmit() {
    if (!match || !picks.length) return;
    setSubmitting(true); setError('');
    try {
      const res = await fetch('/api/challenges', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          matchId: match.id,
          matchSnapshot: {
            id: match.id, homeTeam: match.homeTeam, awayTeam: match.awayTeam,
            homeLogo: match.homeLogo, awayLogo: match.awayLogo,
            league: match.league, sport: match.sport,
            kickoff: match.kickoff, status: match.status,
          },
          picks,
          stakeKes,
          isPublic,
          ...(prefillOpponentId ? { opponentId: prefillOpponentId } : {}),
        }),
      });
      const data = await res.json() as { error?: string; insufficientBalance?: boolean };
      if (!res.ok) {
        setError(data.error || 'Failed to create');
        if (data.insufficientBalance) setStep('stake');
      } else { onCreated(); onClose(); }
    } catch { setError('Network error. Please try again.'); }
    finally { setSubmitting(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg shadow-2xl flex flex-col max-h-[92vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-3">
            {step !== 'match' && (
              <button onClick={() => setStep(step === 'stake' ? 'picks' : 'match')}
                className="text-muted-foreground hover:text-foreground text-lg">←</button>
            )}
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {step === 'match' ? '⚔️ Select a Match' : step === 'picks' ? '🎯 Your Predictions' : '💰 Set Stake'}
              </h2>
              <div className="flex gap-1.5 mt-1">
                {(['match', 'picks', 'stake'] as const).map((s, i) => (
                  <div key={s} className={`h-1 rounded-full transition-all ${step === s ? 'w-8 bg-primary' : i < ['match', 'picks', 'stake'].indexOf(step) ? 'w-4 bg-primary/50' : 'w-4 bg-muted'}`} />
                ))}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground text-2xl leading-none">×</button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">

          {/* Step 1: Select Match */}
          {step === 'match' && (
            <div>
              <p className="text-sm text-muted-foreground mb-3">Only matches with real odds are eligible. Start typing to search.</p>
              <MatchSearch onSelect={m => { setMatch(m); setPicks([]); setStep('picks'); }} />
            </div>
          )}

          {/* Step 2: Select Picks */}
          {step === 'picks' && match && (
            <div className="space-y-4">
              {/* Match mini-card */}
              <div className="p-3 rounded-xl bg-muted border border-border">
                <div className="flex items-center gap-3 justify-between">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <TeamLogo src={match.homeLogo} name={match.homeTeam} size={28} />
                    <span className="text-sm font-semibold text-foreground truncate">{match.homeTeam}</span>
                  </div>
                  <div className="text-center shrink-0 px-2">
                    {match.status === 'live' ? (
                      <div className="text-sm font-bold text-red-400 animate-pulse">🔴 LIVE</div>
                    ) : (
                      <div className="text-xs text-muted-foreground">vs</div>
                    )}
                    {match.odds && (
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {match.odds.home.toFixed(2)} / {match.odds.draw > 1 ? match.odds.draw.toFixed(2) + ' / ' : ''}{match.odds.away.toFixed(2)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
                    <span className="text-sm font-semibold text-foreground truncate text-right">{match.awayTeam}</span>
                    <TeamLogo src={match.awayLogo} name={match.awayTeam} size={28} />
                  </div>
                </div>
                <div className="text-xs text-muted-foreground text-center mt-1.5">{match.league} · {formatKickoff(match.kickoff)}</div>
              </div>

              <PickSelector
                sport={match.sport}
                matchOdds={match.odds || null}
                selectedPicks={picks}
                onChange={setPicks}
                maxPicks={5}
              />

              {picks.length > 0 && (
                <div className="p-3 rounded-xl bg-muted/50 border border-border/50 text-xs text-muted-foreground">
                  <div className="font-semibold text-foreground mb-1">How points work:</div>
                  Each correct pick scores its odds as points. {picks.length} pick{picks.length !== 1 ? 's' : ''} selected = up to <strong className="text-yellow-500">{totalOdds.toFixed(2)} pts</strong> max. Highest total points wins.
                </div>
              )}
            </div>
          )}

          {/* Step 3: Set Stake */}
          {step === 'stake' && match && (
            <div className="space-y-4">
              {/* Summary */}
              <div className="p-3 rounded-xl bg-muted border border-border space-y-2">
                <div className="flex items-center gap-2">
                  <TeamLogo src={match.homeLogo} name={match.homeTeam} size={22} />
                  <span className="text-sm font-medium text-foreground">{match.homeTeam} vs {match.awayTeam}</span>
                  <TeamLogo src={match.awayLogo} name={match.awayTeam} size={22} />
                </div>
                <div className="flex flex-wrap gap-1">
                  {picks.map(p => (
                    <span key={p.pick} className="px-2 py-0.5 rounded-lg bg-primary/15 text-primary text-xs font-medium">
                      {p.pick} @{p.odds.toFixed(2)}
                    </span>
                  ))}
                </div>
                <div className="text-xs text-yellow-500 font-semibold">Max score: {totalOdds.toFixed(2)} pts</div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-2">Stake Amount</label>
                <div className="flex gap-2 flex-wrap mb-2">
                  {STAKES.map(v => (
                    <button key={v} onClick={() => setStakeKes(v)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-all ${stakeKes === v ? 'bg-green-600 border-green-500 text-white' : 'bg-muted border-border text-foreground hover:border-primary/50'}`}>
                      {v === 0 ? 'Free' : `KES ${v.toLocaleString()}`}
                    </button>
                  ))}
                </div>
                <input type="number" min={0} step={50} value={stakeKes}
                  onChange={e => setStakeKes(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-lg bg-muted border border-border text-foreground text-sm focus:outline-none focus:border-primary" />
                {stakeKes > 0 && (
                  <div className="mt-2 p-3 rounded-lg bg-green-500/5 border border-green-500/20 text-xs">
                    <div className="flex justify-between text-foreground">
                      <span>Pot (2× stake)</span><span className="font-bold">KES {(stakeKes * 2).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground mt-0.5">
                      <span>Platform fee (10%)</span><span>−KES {Math.round(stakeKes * 2 * 0.1).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-green-500 font-bold mt-1 border-t border-green-500/20 pt-1">
                      <span>Winner receives</span><span>KES {payout.toLocaleString()}</span>
                    </div>
                    <div className="text-muted-foreground mt-0.5">Draw = full refund, no fee charged.</div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 border border-border/50">
                <button onClick={() => setIsPublic(!isPublic)}
                  className={`relative w-10 h-5 rounded-full transition-colors shrink-0 ${isPublic ? 'bg-primary' : 'bg-muted'}`}>
                  <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${isPublic ? 'translate-x-5' : 'translate-x-0.5'}`} />
                </button>
                <div>
                  <div className="text-sm font-medium text-foreground">{isPublic ? 'Open — any tipster can accept' : 'Private — invite only'}</div>
                  <div className="text-xs text-muted-foreground">{isPublic ? 'Visible to all tipsters in the Open tab' : 'Only your specified opponent can join'}</div>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-sm">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-5 py-4 border-t border-border flex gap-3 shrink-0">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl bg-muted text-foreground font-medium hover:bg-muted/80 transition-colors">
            Cancel
          </button>
          {step === 'picks' && (
            <button onClick={() => setStep('stake')} disabled={picks.length === 0}
              className="flex-1 py-2.5 rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-40 text-primary-foreground font-bold transition-colors">
              Next → Set Stake
            </button>
          )}
          {step === 'stake' && (
            <button onClick={handleSubmit} disabled={submitting}
              className="flex-1 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 disabled:opacity-40 text-white font-bold transition-colors">
              {submitting ? 'Posting…' : `⚔️ Post Challenge${stakeKes > 0 ? ` · KES ${stakeKes.toLocaleString()}` : ''}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Accept Modal ─────────────────────────────────────────────────────────────

function AcceptModal({ challenge, onClose, onAccepted }: {
  challenge: Challenge; onClose: () => void; onAccepted: () => void;
}) {
  const { settings: tzSettings } = useUserSettings();
  const [picks, setPicks] = useState<PickSelection[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [matchOdds, setMatchOdds] = useState<MatchOdds | null>(null);
  const payout = Math.round(challenge.stakeKes * 2 * 0.9);
  const totalOdds = maxPoints(picks);

  // Fetch real match odds when the modal opens
  useEffect(() => {
    if (!challenge.matchId) return;
    fetch(`/api/challenges/match-search?q=${encodeURIComponent(challenge.matchHomeTeam)}&limit=20`)
      .then(r => r.json() as Promise<{ matches: Array<{ id: string; odds?: MatchOdds }> }>)
      .then(data => {
        const m = data.matches?.find(x => x.id === challenge.matchId);
        if (m?.odds) setMatchOdds(m.odds);
      })
      .catch(() => {});
  }, [challenge.matchId, challenge.matchHomeTeam]);

  async function handleAccept() {
    if (!picks.length) { setError('Please select at least one prediction'); return; }
    setSubmitting(true); setError('');
    try {
      const res = await fetch(`/api/challenges/${challenge.id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'accept', picks }),
      });
      const data = await res.json() as { error?: string };
      if (!res.ok) setError(data.error || 'Failed to accept');
      else { onAccepted(); onClose(); }
    } catch { setError('Network error'); } finally { setSubmitting(false); }
  }

  const challPicks = challenge.challengerPicks.length ? challenge.challengerPicks : parsePicks(challenge.challengerPick);
  const takenPicks = new Set(challPicks.map(p => p.pick));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg shadow-2xl flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <div>
            <h2 className="text-lg font-bold text-foreground">⚔️ Accept Challenge</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Choose your predictions · May the best tipster win</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground text-2xl">×</button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Match + opponent's picks */}
          <div className="p-3 rounded-xl bg-muted border border-border">
            <div className="flex items-center gap-2 mb-2">
              <TeamLogo src={challenge.matchHomeLogo} name={challenge.matchHomeTeam} size={24} />
              <span className="text-sm font-semibold text-foreground flex-1 truncate">{challenge.matchHomeTeam} vs {challenge.matchAwayTeam}</span>
              <TeamLogo src={challenge.matchAwayLogo} name={challenge.matchAwayTeam} size={24} />
            </div>
            <div className="text-xs text-muted-foreground">{challenge.matchLeague} · {formatKickoff(challenge.matchKickoff, tzSettings?.timezone || 'Africa/Nairobi')}</div>
          </div>

          <div className="p-3 rounded-xl bg-blue-500/5 border border-blue-500/20">
            <div className="flex items-center gap-2 mb-2">
              <Avatar src={challenge.challenger?.avatar ?? null} name={challenge.challenger?.displayName || '?'} size={24} />
              <span className="text-sm font-semibold text-foreground">{challenge.challenger?.displayName || `User #${challenge.challengerId}`}</span>
              <span className="text-xs text-muted-foreground ml-auto">picked:</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {challPicks.map(p => (
                <span key={p.pick} className="px-2 py-0.5 rounded-lg bg-blue-500/15 text-blue-400 text-xs font-medium">
                  {p.pick} @{p.odds.toFixed(2)}
                </span>
              ))}
            </div>
            <div className="text-xs text-yellow-500 font-semibold mt-1.5">Max: {maxPoints(challPicks).toFixed(2)} pts</div>
          </div>

          <div>
            <div className="text-sm font-semibold text-foreground mb-2">Your Counter-Picks</div>
            <PickSelector
              sport={challenge.matchSport}
              matchOdds={matchOdds}
              selectedPicks={picks}
              onChange={p => setPicks(p.filter(x => !takenPicks.has(x.pick)))}
              maxPicks={5}
            />
            {picks.length > 0 && (
              <p className="text-xs text-muted-foreground mt-2">
                Your max score: <strong className="text-yellow-500">{totalOdds.toFixed(2)} pts</strong>
              </p>
            )}
          </div>

          {challenge.stakeKes > 0 && (
            <div className="p-3 rounded-lg bg-yellow-500/5 border border-yellow-500/20 text-xs">
              <div className="flex justify-between text-foreground font-medium">
                <span>⚠️ Locks your stake</span><span>KES {challenge.stakeKes.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-green-500 font-bold mt-1">
                <span>Winner receives</span><span>KES {payout.toLocaleString()}</span>
              </div>
              <div className="text-muted-foreground mt-0.5">Equal points = draw = full refund.</div>
            </div>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <div className="px-5 py-4 border-t border-border flex gap-3 shrink-0">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl bg-muted text-foreground font-medium">Cancel</button>
          <button onClick={handleAccept} disabled={!picks.length || submitting}
            className="flex-1 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 disabled:opacity-40 text-white font-bold transition-colors">
            {submitting ? 'Accepting…' : `Accept${challenge.stakeKes > 0 ? ` · KES ${challenge.stakeKes.toLocaleString()}` : ' Challenge'}`}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Challenge Card ───────────────────────────────────────────────────────────

function ShareButton({ challengeId }: { challengeId: number }) {
  const [copied, setCopied] = useState(false);
  function handleShare() {
    const url = `${window.location.origin}/challenges?join=${challengeId}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {
      prompt('Copy this link to share your challenge:', url);
    });
  }
  return (
    <button
      onClick={handleShare}
      title="Copy invite link"
      className="flex items-center gap-1 px-2 py-0.5 rounded text-xs text-muted-foreground hover:text-foreground hover:bg-muted/60 border border-transparent hover:border-border/60 transition-all"
    >
      {copied ? (
        <><span className="text-green-400 font-semibold">✓</span><span className="text-green-400 font-semibold">Copied!</span></>
      ) : (
        <><svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg><span>Share</span></>
      )}
    </button>
  );
}

function ChallengeCard({ challenge, currentUserId, onAccept, onCancel, liveData }: {
  challenge: Challenge; currentUserId?: number;
  onAccept: (c: Challenge) => void; onCancel: (id: number) => void;
  liveData?: LiveMatchData;
}) {
  const { settings: tzSettings, isLoaded } = useUserSettings();
  const tz = (isLoaded && tzSettings.timezone) ? tzSettings.timezone : getBrowserTimezone();
  const { status, challengerId, challengedId, winnerId, drawRefunded } = challenge;
  const settled = status === 'settled';
  const active = status === 'active';
  const pending = status === 'pending';
  const canAccept = pending && !!currentUserId && currentUserId !== challengerId && (!challengedId || challengedId === currentUserId);
  const canCancel = (pending || active) && currentUserId === challengerId;

  // Determine if match is live: trust liveData status when present, but also
  // use kickoff time as a fallback for stale API statuses (e.g. "scheduled" after kickoff)
  const kickoffMs = challenge.matchKickoff ? (parseKickoff(challenge.matchKickoff)?.getTime() ?? 0) : 0;
  const nowMs = Date.now();
  const withinMatchWindow = kickoffMs > 0 && nowMs >= kickoffMs && nowMs - kickoffMs < 3 * 60 * 60 * 1000;
  const live = liveData
    ? (isMatchLive(liveData.status) || (!isMatchFinished(liveData.status) && withinMatchWindow))
    : withinMatchWindow;
  const finished = liveData ? isMatchFinished(liveData.status) : settled;
  const homeScore = liveData?.homeScore ?? null;
  const awayScore = liveData?.awayScore ?? null;

  const challPicks = challenge.challengerPicks.length ? challenge.challengerPicks : parsePicks(challenge.challengerPick);
  const opPicks = challenge.challengedPicks.length ? challenge.challengedPicks : parsePicks(challenge.challengedPick);

  const cPts = (live || finished) ? calcLivePoints(challPicks, homeScore, awayScore) : 0;
  const oPts = (live || finished) ? calcLivePoints(opPicks, homeScore, awayScore) : 0;

  const challengerWon = settled && winnerId === challengerId && !drawRefunded;
  const challengedWon = settled && winnerId === challengedId && !drawRefunded;
  const isDraw = settled && drawRefunded;

  const payout = Math.round(challenge.stakeKes * 2 * 0.9);

  return (
    <div className={`rounded-xl border overflow-hidden transition-all ${
      settled ? 'border-border/50 bg-card/80' :
      active && live ? 'border-red-500/30 bg-card shadow-lg shadow-red-500/5' :
      active ? 'border-primary/20 bg-card shadow-md' :
      'border-border bg-card hover:border-primary/30 hover:shadow-md'
    }`}>

      {/* Match header */}
      <div className="px-3 pt-2.5 pb-2 border-b border-border/50">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-muted-foreground truncate flex-1 mr-2">{challenge.matchLeague}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {!settled && <ShareButton challengeId={challenge.id} />}
            {!settled && <WatchButton challengeId={challenge.id} initialWatchers={challenge.watchers} />}
            {settled ? (
              isDraw
                ? <span className="px-2 py-0.5 rounded text-xs font-bold bg-yellow-500/15 text-yellow-500 border border-yellow-500/30">🤝 Draw</span>
                : <span className="px-2 py-0.5 rounded text-xs font-bold bg-green-500/15 text-green-500 border border-green-500/30">✅ Settled</span>
            ) : active && live
              ? <span className="px-2 py-0.5 rounded text-xs font-bold bg-red-500/20 text-red-400 border border-red-500/40 animate-pulse">🔴 LIVE</span>
              : active && finished
                ? <span className="px-2 py-0.5 rounded text-xs font-bold bg-muted text-muted-foreground border border-border">⏱ FT</span>
                : active
                  ? <span className="px-2 py-0.5 rounded text-xs font-bold bg-primary/15 text-primary border border-primary/30">⚔️ Active</span>
                  : <span className="px-2 py-0.5 rounded text-xs font-bold bg-yellow-500/15 text-yellow-500 border border-yellow-500/30">🔓 Open</span>
            }
          </div>
        </div>
        {/* Score row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <TeamLogo src={challenge.matchHomeLogo} name={challenge.matchHomeTeam} size={24} />
            <span className="text-sm font-semibold text-foreground truncate">{challenge.matchHomeTeam}</span>
          </div>
          <div className="text-center shrink-0 px-2">
            {live && liveData && liveData.homeScore !== null ? (
              <>
                <div className="text-xl font-extrabold tabular-nums text-foreground leading-none">
                  {liveData.homeScore ?? 0} – {liveData.awayScore ?? 0}
                </div>
                <div className="text-xs text-red-400 font-bold">{liveData.minute ? `${liveData.minute}'` : 'LIVE'}</div>
              </>
            ) : live && !liveData ? (
              // Kicked off but no score data yet
              <>
                <div className="text-xs text-muted-foreground">{formatKickoff(challenge.matchKickoff, tz)}</div>
                <div className="text-xs font-bold text-red-400 animate-pulse">LIVE</div>
              </>
            ) : (finished || settled) && homeScore !== null ? (
              <>
                <div className="text-lg font-extrabold tabular-nums text-foreground leading-none">
                  {homeScore} – {awayScore}
                </div>
                <div className="text-xs text-muted-foreground font-medium">FT</div>
              </>
            ) : settled ? (
              // Settled but no score stored — still show FT, never show "Kick-off!"
              <div className="text-xs text-muted-foreground font-medium">FT</div>
            ) : challenge.matchKickoff ? (
              <>
                <div className="text-xs text-muted-foreground">{formatKickoff(challenge.matchKickoff, tz)}</div>
                <div className="text-xs font-bold text-primary">{countdown(challenge.matchKickoff)}</div>
              </>
            ) : (
              <div className="text-xs text-muted-foreground">TBD</div>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end">
            <span className="text-sm font-semibold text-foreground truncate text-right">{challenge.matchAwayTeam}</span>
            <TeamLogo src={challenge.matchAwayLogo} name={challenge.matchAwayTeam} size={24} />
          </div>
        </div>
      </div>

      {/* Battle section */}
      <div className="px-3 py-2.5 space-y-2.5">
        {/* Two-column picks battle */}
        <div className="grid grid-cols-2 gap-2">
          {/* Challenger */}
          <div className={`rounded-lg p-2.5 border ${challengerWon ? 'bg-green-500/10 border-green-500/40' : isDraw ? 'bg-yellow-500/10 border-yellow-500/30' : 'bg-muted/40 border-border/60'}`}>
            <div className="flex items-center gap-2 mb-2">
              <Avatar src={challenge.challenger?.avatar ?? null} name={challenge.challenger?.displayName || '?'} size={24} />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-foreground truncate">{challenge.challenger?.displayName || `User #${challengerId}`}</div>
                <div className="text-xs text-muted-foreground">{challenge.challenger?.won ?? 0}W · {challenge.challenger?.lost ?? 0}L</div>
              </div>
              {challengerWon && <span className="text-base shrink-0">🏆</span>}
            </div>
            <PicksList picks={challPicks} homeScore={homeScore} awayScore={awayScore} finished={finished || settled} live={live} />
            {(live || finished || settled) && cPts > 0 && (
              <div className={`mt-2 text-center font-bold tabular-nums text-lg ${challengerWon ? 'text-green-400' : cPts > oPts ? 'text-yellow-400' : 'text-muted-foreground'}`}>
                {cPts.toFixed(2)} <span className="text-xs font-normal">pts</span>
              </div>
            )}
          </div>

          {/* Challenged / Open slot */}
          {challenge.challenged && opPicks.length > 0 ? (
            <div className={`rounded-xl p-3 border ${challengedWon ? 'bg-green-500/10 border-green-500/40' : isDraw ? 'bg-yellow-500/10 border-yellow-500/30' : 'bg-muted/40 border-border/60'}`}>
              <div className="flex items-center gap-2 mb-2">
                <Avatar src={challenge.challenged.avatar ?? null} name={challenge.challenged.displayName || '?'} size={24} />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-foreground truncate">{challenge.challenged.displayName}</div>
                  <div className="text-xs text-muted-foreground">{challenge.challenged.won ?? 0}W · {challenge.challenged.lost ?? 0}L</div>
                </div>
                {challengedWon && <span className="text-base shrink-0">🏆</span>}
              </div>
              <PicksList picks={opPicks} homeScore={homeScore} awayScore={awayScore} finished={finished || settled} live={live} />
              {(live || finished || settled) && oPts > 0 && (
                <div className={`mt-2 text-center font-bold tabular-nums text-lg ${challengedWon ? 'text-green-400' : oPts > cPts ? 'text-yellow-400' : 'text-muted-foreground'}`}>
                  {oPts.toFixed(2)} <span className="text-xs font-normal">pts</span>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl p-3 border border-dashed border-border bg-muted/20 flex flex-col items-center justify-center gap-2 min-h-[100px]">
              {challenge.challenged && !opPicks.length ? (
                <>
                  <Avatar src={challenge.challenged.avatar ?? null} name={challenge.challenged.displayName || '?'} size={28} />
                  <div className="text-xs font-semibold text-foreground text-center">{challenge.challenged.displayName}</div>
                  <span className="text-xs text-muted-foreground italic">Awaiting picks…</span>
                </>
              ) : (
                <>
                  <div className="text-2xl">🎯</div>
                  <div className="text-xs font-semibold text-foreground">Open slot</div>
                  <div className="text-xs text-muted-foreground">Any tipster can join</div>
                  {canAccept && (
                    <button onClick={() => onAccept(challenge)}
                      className="mt-1 px-3 py-1 bg-green-600 hover:bg-green-500 text-white text-xs font-bold rounded-lg transition-colors">
                      ⚔️ Accept
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* VS + stake in centre (shown above on mobile by floating element) */}
        {challenge.stakeKes > 0 && (
          <div className="flex items-center justify-center gap-2 -mt-1">
            <div className="h-px flex-1 bg-border/50" />
            <div className="text-center px-3">
              <div className="text-sm font-bold text-yellow-500">KES {(challenge.stakeKes * 2).toLocaleString()}</div>
              <div className="text-xs text-muted-foreground">prize pot</div>
            </div>
            <div className="h-px flex-1 bg-border/50" />
          </div>
        )}

        {/* Points comparison bar (only when match is live or finished) */}
        {(challPicks.length > 0 && opPicks.length > 0) && (
          <PointsBar
            challengerPicks={challPicks}
            challengedPicks={opPicks}
            homeScore={homeScore}
            awayScore={awayScore}
            challengerName={challenge.challenger?.displayName || 'Challenger'}
            challengedName={challenge.challenged?.displayName || 'Opponent'}
            live={live}
            finished={finished || settled}
            winnerId={settled ? winnerId : undefined}
            challengerId={challengerId}
          />
        )}

        {/* Result line for settled */}
        {settled && (() => {
          const cPtsSettled = calcLivePoints(challPicks, homeScore, awayScore);
          const oPtsSettled = calcLivePoints(opPicks, homeScore, awayScore);
          const tiedOnPts = !isDraw && winnerId !== null && cPtsSettled === oPtsSettled;
          return (
            <div className={`text-center text-sm font-semibold py-1 rounded-lg ${isDraw ? 'text-yellow-500 bg-yellow-500/5' : 'text-green-500 bg-green-500/5'}`}>
              {isDraw ? (
                `🤝 Perfectly tied — draw${challenge.stakeKes > 0 ? ` · KES ${challenge.stakeKes.toLocaleString()} refunded` : ''}`
              ) : tiedOnPts ? (
                <>
                  🏆 {winnerId === challengerId ? challenge.challenger?.displayName : challenge.challenged?.displayName} wins by tiebreaker
                  <span className="text-xs font-normal text-muted-foreground ml-1">(lost fewer pts)</span>
                  {challenge.stakeKes > 0 && ` · KES ${payout.toLocaleString()}`}
                </>
              ) : (
                <>
                  🏆 {winnerId === challengerId ? challenge.challenger?.displayName : challenge.challenged?.displayName} wins
                  {challenge.stakeKes > 0 && ` · KES ${payout.toLocaleString()}`}
                </>
              )}
            </div>
          );
        })()}

        {/* Community vote bar */}
        {(challenge.challengerVotes + challenge.opponentVotes) > 0 && challenge.challenged && (
          <VoteBar
            challengerVotes={challenge.challengerVotes}
            opponentVotes={challenge.opponentVotes}
            challengerName={challenge.challenger?.displayName || 'Challenger'}
            opponentName={challenge.challenged?.displayName || 'Opponent'}
          />
        )}

        {/* Action buttons */}
        {((canAccept && !challenge.challenged) || canCancel) && (
          <div className="flex gap-2 pt-1">
            {canAccept && !challenge.challenged && (
              <button onClick={() => onAccept(challenge)}
                className="flex-1 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold transition-colors">
                ⚔️ Accept{challenge.stakeKes > 0 ? ` · KES ${challenge.stakeKes.toLocaleString()}` : ' Challenge'}
              </button>
            )}
            {canCancel && (
              <button onClick={() => onCancel(challenge.id)}
                className="px-4 py-2 rounded-xl bg-muted hover:bg-destructive/10 text-muted-foreground hover:text-destructive text-sm border border-border transition-colors">
                Cancel
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Display helpers ─────────────────────────────────────────────────────────

function potFor(c: Challenge): number {
  return c.stakeKes * 2;
}

function payoutFor(c: Challenge): number {
  return Math.round(c.stakeKes * 2 * 0.9);
}

type LeaderRow = {
  id: number; name: string; avatar: string | null;
  won: number; played: number; draws: number; earnings: number;
};

function buildLeaderboard(challenges: Challenge[]): LeaderRow[] {
  const map = new Map<number, LeaderRow>();
  const add = (id: number, p: Participant | null, won: boolean, draw: boolean, earnings: number) => {
    const name = p?.displayName || p?.username || `Tipster #${id}`;
    const row = map.get(id) || { id, name, avatar: p?.avatar ?? null, won: 0, played: 0, draws: 0, earnings: 0 };
    row.played += 1;
    if (won) { row.won += 1; row.earnings += earnings; }
    if (draw) row.draws += 1;
    map.set(id, row);
  };
  for (const c of challenges) {
    if (c.status !== 'settled') continue;
    const payout = c.drawRefunded ? 0 : payoutFor(c);
    add(c.challengerId, c.challenger, c.winnerId === c.challengerId && !c.drawRefunded, c.drawRefunded, payout);
    if (c.challengedId) add(c.challengedId, c.challenged, c.winnerId === c.challengedId && !c.drawRefunded, c.drawRefunded, payout);
  }
  return [...map.values()]
    .filter(r => r.played > 0)
    .sort((a, b) => (b.won / b.played) - (a.won / a.played) || b.won - a.won || b.earnings - a.earnings)
    .slice(0, 10);
}

function winnerNameOf(c: Challenge): string {
  if (c.winnerId === c.challengerId) return c.challenger?.displayName || 'Challenger';
  if (c.winnerId === c.challengedId) return c.challenged?.displayName || 'Opponent';
  return 'Tipster';
}

// ─── Top Challengers ─────────────────────────────────────────────────────────

function TopChallengers({ rows }: { rows: LeaderRow[] }) {
  const MEDALS = ['🥇', '🥈', '🥉'];
  return (
    <section className="chz-card p-3 sm:p-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="chz-title">🏆 Leaderboard — Top 10</h3>
        <span className="chz-chip">This season</span>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-[#93a7ca]">No settled battles yet. The first winner takes the top spot.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-0 sm:min-w-[430px] border-collapse text-left">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-[#7f95bd]">
                <th className="py-2 pr-1 font-semibold">#</th>
                <th className="py-2 px-2 font-semibold">Tipster</th>
                <th className="py-2 px-2 text-center font-semibold">Won / Played</th>
                <th className="hidden sm:table-cell py-2 px-2 text-center font-semibold">Win Rate</th>
                <th className="py-2 pl-2 text-right font-semibold">Prize</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const pct = Math.round((r.won / r.played) * 100);
                return (
                  <tr key={r.id} className="border-t border-white/10">
                    <td className="py-2.5 pr-1 text-center">
                      {MEDALS[i] || <span className="text-xs font-bold text-[#93a7ca]">{i + 1}</span>}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-2">
                        <Avatar src={r.avatar} name={r.name} size={26} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-xs font-bold text-white truncate">
                            <span className="truncate">{r.name}</span>
                            <span className="text-sky-400 shrink-0" title="Verified tipster">✔</span>
                          </div>
                          <div className="text-[10px] text-[#93a7ca]">{r.won}W · {r.played - r.won - r.draws}L{r.draws ? ` · ${r.draws}D` : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-center text-xs font-semibold tabular-nums text-[#dbe7ff]">{r.won} / {r.played}</td>
                    <td className={`hidden sm:table-cell py-2.5 px-2 text-center text-xs font-bold tabular-nums ${pct >= 60 ? 'text-emerald-400' : pct >= 40 ? 'text-yellow-400' : 'text-rose-400'}`}>{pct}%</td>
                    <td className="py-2.5 pl-2 text-right text-xs font-bold tabular-nums chz-gold">
                      {r.earnings > 0 ? `KES ${r.earnings.toLocaleString()}` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ─── Recent Results ──────────────────────────────────────────────────────────

function RecentResults({ challenges, onViewAll }: { challenges: Challenge[]; onViewAll: () => void }) {
  const rows = challenges
    .filter(c => c.status === 'settled' && c.winnerId && !c.drawRefunded)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 6);

  return (
    <section className="chz-card p-3 sm:p-4">
      <h3 className="chz-title mb-2">📊 Recent Results</h3>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-xs text-[#93a7ca]">Results appear as soon as a battle settles.</p>
      ) : (
        <div className="space-y-2.5">
          {rows.map(c => {
            const payout = payoutFor(c);
            return (
              <div key={c.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">{c.matchHomeTeam} vs {c.matchAwayTeam}</div>
                  <div className="text-[10px] text-[#93a7ca] truncate">🏆 {winnerNameOf(c)}</div>
                </div>
                <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400">Win</span>
                <span className="shrink-0 text-xs font-extrabold tabular-nums chz-gold">
                  {payout > 0 ? `+KES ${payout.toLocaleString()}` : 'Won'}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <button onClick={onViewAll} className="mt-3 w-full rounded-lg border border-[#ffc21e]/30 py-1.5 text-xs font-bold chz-gold hover:bg-[#ffc21e]/10 transition-colors">
        View All Results →
      </button>
    </section>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const MENU: Array<{ id: string; label: string; icon: string }> = [
  { id: 'all', label: 'All Challenges', icon: '🏆' },
  { id: 'active', label: 'Active Challenges', icon: '⚔️' },
  { id: 'pending', label: 'Open Challenges', icon: '🔓' },
  { id: 'settled', label: 'Completed', icon: '✅' },
  { id: 'history', label: 'My Challenges', icon: '👤' },
];

const CHZ_CSS = `
#chz{background:radial-gradient(1200px 500px at 50% -10%, #12305f 0%, #071633 45%, #050f24 100%);color:#eaf0ff;border-radius:16px;padding:8px 0 14px;}
#chz .chz-card{background:linear-gradient(180deg,#0c1f44 0%,#091731 100%);border:1px solid rgba(255,255,255,.09);border-radius:12px;box-shadow:0 8px 20px rgba(0,0,0,.22);}
#chz .chz-title{font-size:13px;font-weight:800;color:#eaf0ff;display:flex;align-items:center;gap:6px;letter-spacing:.01em;}
#chz .chz-sub{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#a9bce0;}
#chz .chz-gold{color:#ffc21e;}
#chz .chz-chip{font-size:10px;font-weight:700;color:#cfe0ff;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);border-radius:999px;padding:3px 9px;}
#chz .chz-btn-gold{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:linear-gradient(180deg,#ffd451 0%,#ffb100 100%);color:#0b1730;font-weight:800;border-radius:10px;box-shadow:0 8px 20px rgba(255,178,0,.28);transition:transform .15s ease, filter .15s ease;}
#chz .chz-btn-gold:hover{filter:brightness(1.05);transform:translateY(-1px);}
#chz .chz-btn-ghost{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#eaf0ff;font-weight:700;border-radius:10px;}
#chz .chz-btn-ghost:hover{background:rgba(255,255,255,.1);}
#chz .chz-hero{position:relative;overflow:hidden;border-radius:16px;border:1px solid rgba(255,255,255,.08);}
#chz .chz-hero-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center right;}
#chz .chz-hero-shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(4,15,36,.96) 0%,rgba(4,15,36,.72) 45%,rgba(4,15,36,.15) 100%);}
#chz .chz-menu{display:flex;align-items:center;gap:6px;width:100%;padding:6px 8px;border-radius:8px;font-size:11px;line-height:1.25;font-weight:600;color:#b8c8e8;transition:background .15s,color .15s;}
#chz .chz-menu:hover{background:rgba(255,255,255,.06);color:#fff;}
#chz .chz-menu.on{background:linear-gradient(90deg,#1656e0 0%,#2f7bff 100%);color:#fff;box-shadow:0 6px 16px rgba(30,90,220,.35);}
#chz .chz-menu-badge{margin-left:auto;font-size:10px;font-weight:800;background:rgba(255,255,255,.16);color:#fff;border-radius:999px;padding:1px 7px;}
#chz .bg-card,#chz .bg-card\\/80{background-color:#0c1e42!important;}
#chz .bg-muted,#chz .bg-muted\\/80,#chz .bg-muted\\/60,#chz .bg-muted\\/50,#chz .bg-muted\\/40,#chz .bg-muted\\/20{background-color:rgba(255,255,255,.06)!important;}
#chz .text-foreground{color:#eaf0ff!important;}
#chz .text-muted-foreground{color:#93a7ca!important;}
#chz .border-border,#chz .border-border\\/40,#chz .border-border\\/50,#chz .border-border\\/60{border-color:rgba(255,255,255,.10)!important;}
#chz .border-dashed{border-color:rgba(255,255,255,.2)!important;}
@media(min-width:640px){#chz{padding:12px 0 20px;}}
#chz .chz-menu-badge{margin-left:auto;min-width:18px;text-align:center;font-size:9px;font-weight:800;background:rgba(255,255,255,.16);color:#fff;border-radius:999px;padding:1px 5px;}
`;

export default function ChallengesPage() {
  const { user } = useAuth();
  const { open: openAuthModal } = useAuthModal();
  const { settings: tzSettings } = useUserSettings();
  const searchParams = useSearchParams();
  const opponentParam = searchParams.get('opponent');
  const prefillOpponent = opponentParam ? parseInt(opponentParam, 10) : undefined;
  const joinParam = searchParams.get('join');
  const joinChallengeId = joinParam ? parseInt(joinParam, 10) : null;

  const [showCreate, setShowCreate] = useState(false);
  const [prefillOpponentId, setPrefillOpponentId] = useState<number | undefined>(undefined);
  const [acceptTarget, setAcceptTarget] = useState<Challenge | null>(null);
  const [tab, setTab] = useState('active');
  const [sportFilter, setSportFilter] = useState('');
  const [joinHandled, setJoinHandled] = useState(false);

  // Auto-open create modal when ?opponent= is in the URL
  useEffect(() => {
    if (prefillOpponent && user) {
      setPrefillOpponentId(prefillOpponent);
      setShowCreate(true);
    }
  }, [prefillOpponent, user]);

  const { data, mutate, isLoading } = useSWR<{ challenges: Challenge[] }>(
    '/api/challenges?status=all', fetcher, { refreshInterval: 30000 });

  const all = data?.challenges || [];

  // Auto-open accept modal when ?join=challengeId is in the URL
  useEffect(() => {
    if (!joinChallengeId || joinHandled || isLoading) return;
    const target = all.find(c => c.id === joinChallengeId);
    if (!target) return;
    setJoinHandled(true);
    if (!user) { openAuthModal('login'); return; }
    setTab('pending');
    setTimeout(() => setAcceptTarget(target), 150);
  }, [joinChallengeId, joinHandled, isLoading, all, user, openAuthModal]);

  // Live data for active challenges via SSE (real-time, no polling)
  const liveIds = useMemo(
    () => all.filter(c => c.status === 'active' && !challengeIsStale(c)).map(c => c.matchId).filter(Boolean),
    [all]
  );
  const handleAllFinished = useCallback(() => {
    setTimeout(() => { mutate(); }, 2500);
  }, [mutate]);

  const liveMap = useLiveStream(liveIds, handleAllFinished);

  // Hide old battles that still await a result. The store cancels them too,
  // but the page must never show a backdated match as live or upcoming.
  const activeChallenges = all.filter(c => c.status === 'active' && !challengeIsStale(c));
  const pendingChallenges = all.filter(c => c.status === 'pending' && !challengeIsStale(c));

  // Split active challenges into truly live (match in progress) vs upcoming (not started yet).
  const trulyLive = activeChallenges.filter(c => {
    const ld = liveMap[c.matchId];
    const kickoffMs = c.matchKickoff ? (parseKickoff(c.matchKickoff)?.getTime() ?? 0) : 0;
    const now = Date.now();
    const withinMatchWindow = kickoffMs > 0 && now >= kickoffMs && now - kickoffMs < 3 * 60 * 60 * 1000;

    if (ld) {
      if (isMatchLive(ld.status)) return true;
      if (isMatchFinished(ld.status)) return false;
      return withinMatchWindow;
    }
    return withinMatchWindow;
  });

  const upcomingActive = activeChallenges.filter(c => {
    const ld = liveMap[c.matchId];
    const kickoffMs = c.matchKickoff ? (parseKickoff(c.matchKickoff)?.getTime() ?? 0) : 0;
    const now = Date.now();
    const kickedOff = kickoffMs > 0 && now >= kickoffMs;

    if (ld) {
      if (isMatchLive(ld.status)) return false;
      if (isMatchFinished(ld.status)) return false;
      return !kickedOff;
    }
    if (!c.matchKickoff) return true;
    return !kickedOff;
  });

  const awaitingSettlement = activeChallenges.filter(c => {
    const ld = liveMap[c.matchId];
    return ld ? isMatchFinished(ld.status) : false;
  });

  // Personal history: user's settled challenges sorted by date desc
  const myHistory = useMemo(() => {
    if (!user) return [];
    return all
      .filter(c => c.status === 'settled' && (c.challengerId === user.id || c.challengedId === user.id))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [all, user]);

  const myStats = useMemo(() => {
    let wins = 0, losses = 0, draws = 0, earned = 0;
    for (const c of myHistory) {
      if (c.drawRefunded) { draws++; }
      else if (c.winnerId === user?.id) { wins++; earned += payoutFor(c); }
      else { losses++; }
    }
    return { wins, losses, draws, earned };
  }, [myHistory, user]);

  const counts = {
    live: trulyLive.length,
    upcoming: upcomingActive.length,
    active: activeChallenges.length - awaitingSettlement.length,
    pending: pendingChallenges.length,
    settled: all.filter(c => c.status === 'settled').length,
    history: myHistory.length,
    all: all.filter(c => c.status !== 'cancelled' && !challengeIsStale(c)).length,
  };

  // Auto-switch to pending tab only if there are truly NO active challenges at all
  useEffect(() => {
    if (!isLoading && activeChallenges.length === 0 && counts.pending > 0 && tab === 'active') setTab('pending');
  }, [isLoading, activeChallenges.length, counts.pending, tab]);

  const filtered = all.filter(c => {
    if (tab === 'history') return false;
    if (challengeIsStale(c)) return false;
    if (tab !== 'all' && c.status !== tab) return false;
    if (tab === 'all' && c.status === 'cancelled') return false;
    if (tab === 'active') {
      const ld = liveMap[c.matchId];
      if (ld && isMatchFinished(ld.status)) return false;
    }
    if (sportFilter && !c.matchSport.toLowerCase().includes(sportFilter)) return false;
    return true;
  });

  const rankOf = (c: Challenge) => {
    if (c.status === 'active') return trulyLive.some(x => x.id === c.id) ? 0 : 1;
    if (c.status === 'pending') return 2;
    return 3;
  };

  const sortedFiltered = [...filtered].sort((a, b) => {
    if (a.status === 'settled' && b.status === 'settled') {
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    }
    if (tab === 'active' || tab === 'all') {
      const ra = rankOf(a), rb = rankOf(b);
      if (ra !== rb) return ra - rb;
    }
    return (parseKickoff(a.matchKickoff)?.getTime() ?? 0) - (parseKickoff(b.matchKickoff)?.getTime() ?? 0);
  });

  const leaderboard = useMemo(() => buildLeaderboard(all), [all]);

  const featured = useMemo(() => {
    const pool = all.filter(c => (c.status === 'active' || c.status === 'pending') && c.stakeKes > 0 && !challengeIsStale(c));
    pool.sort((a, b) => b.stakeKes - a.stakeKes);
    return pool[0] || all.find(c => c.status === 'active' && !challengeIsStale(c)) || all.find(c => c.status === 'pending' && !challengeIsStale(c)) || null;
  }, [all]);

  const topPrize = useMemo(
    () => all.reduce((max, c) => ((c.status === 'active' || c.status === 'pending') && !challengeIsStale(c)) ? Math.max(max, potFor(c)) : max, 0),
    [all]
  );

  const openTiles = useMemo(() => {
    const open = [...pendingChallenges].sort((a, b) =>
      (parseKickoff(a.matchKickoff)?.getTime() ?? 0) - (parseKickoff(b.matchKickoff)?.getTime() ?? 0));
    if (open.length) return open.slice(0, 3);
    return [...activeChallenges].sort((a, b) => b.stakeKes - a.stakeKes).slice(0, 3);
  }, [pendingChallenges, activeChallenges]);

  const handleCancel = async (id: number) => {
    if (!confirm('Cancel this challenge? Your stake will be refunded.')) return;
    await fetch(`/api/challenges/${id}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cancel' }),
    });
    mutate();
  };

  const handleJoin = (c: Challenge) => {
    if (!user) { openAuthModal('login'); return; }
    if (c.status === 'pending') { setAcceptTarget(c); return; }
    document.getElementById('chz-battles')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleNewChallenge = () => {
    if (!user) { openAuthModal('login'); return; }
    setShowCreate(true);
  };

  const renderCards = (list: Challenge[]) => list.map(c => (
    <ChallengeCard key={c.id} challenge={c} currentUserId={user?.id}
      onAccept={setAcceptTarget} onCancel={handleCancel}
      liveData={liveMap[c.matchId]} />
  ));

  const listTitle = tab === 'history' ? 'My Challenge History'
    : tab === 'settled' ? 'Completed Battles'
      : tab === 'pending' ? 'Open Challenges'
        : tab === 'all' ? 'All Battles'
          : 'Live & Upcoming Battles';

  return (
    <div id="chz" className="-mt-3 sm:-mt-4">
      <style>{CHZ_CSS}</style>
      <div className="mx-auto max-w-[1440px] px-2 sm:px-4 py-3 sm:py-5">

        {/* ── Hero ── */}
        <section className="chz-hero mb-3 sm:mb-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/challenges/hero.jpg" alt="" aria-hidden="true" className="chz-hero-img" />
          <div className="chz-hero-shade" />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-8 py-4 sm:py-6 min-h-[150px] sm:min-h-[170px]">
            <div className="min-w-0">
              <div className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.22em] chz-gold">Betcheza Arena</div>
              <h1 className="mt-1 text-[26px] leading-none sm:text-4xl xl:text-5xl font-black text-white">
                Tipster <span className="chz-gold">Challenges</span>
              </h1>
              <p className="mt-1 text-xs sm:text-base font-semibold text-[#d7e6ff]">Pick. Win. Climb the Leaderboard!</p>
              <p className="mt-1 hidden sm:block text-xs text-[#a9bce0] max-w-xl">
                Pick your predictions. Score points for every correct pick. The highest score takes the prize pot.
              </p>
            </div>
            <div className="flex flex-col items-start sm:items-end gap-2 shrink-0">
              <div className="hidden md:block text-right leading-tight">
                <div className="text-lg xl:text-xl font-extrabold text-white">Show Your Betting Skills</div>
                <div className="text-lg xl:text-xl font-extrabold chz-gold">and Win Big!</div>
              </div>
              <button onClick={handleNewChallenge} className="chz-btn-gold px-4 py-2 text-xs sm:text-sm">
                + New Challenge
              </button>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_300px] gap-2.5 sm:gap-3">

          {/* ── Left: menu ── */}
          <aside className="space-y-2.5 sm:space-y-3 order-1">
            <div className="chz-card p-2.5 sm:p-3">
              <div className="chz-title px-1 mb-2">🏆 Challenge Menu</div>
              <nav className="grid grid-cols-2 gap-1 lg:grid-cols-1 lg:gap-0.5">
                {MENU.map(m => (
                  <button key={m.id} onClick={() => setTab(m.id)}
                    className={`chz-menu ${tab === m.id ? 'on' : ''}`}>
                    <span className="text-sm leading-none">{m.icon}</span>
                    <span className="truncate">{m.label}</span>
                    {m.id === 'active' && counts.active > 0 && <span className="chz-menu-badge">{counts.active}</span>}
                    {m.id === 'pending' && counts.pending > 0 && <span className="chz-menu-badge">{counts.pending}</span>}
                    {m.id === 'settled' && counts.settled > 0 && <span className="chz-menu-badge">{counts.settled}</span>}
                    {m.id === 'history' && counts.history > 0 && <span className="chz-menu-badge">{counts.history}</span>}
                  </button>
                ))}
                <Link href="/faq" className="chz-menu">
                  <span className="text-sm leading-none">ℹ️</span>
                  <span className="truncate">Rules &amp; FAQ</span>
                </Link>
              </nav>
            </div>

            {/* Rewards promo */}
            <div className="chz-card relative overflow-hidden p-4 text-center border-[#ffc21e]/30">
              <div className="pointer-events-none absolute -top-6 -right-4 text-6xl opacity-20">🏆</div>
              <div className="text-3xl mb-1">🏆</div>
              <div className="text-base font-extrabold text-white leading-tight">Win Amazing</div>
              <div className="text-base font-extrabold chz-gold leading-tight">Rewards!</div>
              <p className="mt-1 text-[11px] text-[#a9bce0]">Every battle has a cash prize pot.</p>
              <button onClick={handleNewChallenge} className="chz-btn-gold mt-3 w-full py-2 text-sm">Join Now →</button>
            </div>

            {/* How points work */}
            <div className="chz-card p-4 hidden lg:block">
              <div className="chz-title mb-2">🎯 How Points Work</div>
              <ol className="space-y-1.5 text-[11px] text-[#a9bce0]">
                <li className="flex gap-1.5"><span className="chz-gold font-bold">1.</span>Pick 1–5 predictions per match</li>
                <li className="flex gap-1.5"><span className="chz-gold font-bold">2.</span>Each correct pick scores its real odds as points</li>
                <li className="flex gap-1.5"><span className="chz-gold font-bold">3.</span>Highest total points wins the pot (90%)</li>
                <li className="flex gap-1.5"><span className="chz-gold font-bold">4.</span>A perfect tie refunds both stakes</li>
              </ol>
            </div>
          </aside>

          {/* ── Centre ── */}
          <div className="order-2 space-y-2.5 sm:space-y-3 min-w-0">

            {/* Current challenge */}
            <section className="chz-card p-3 sm:p-4">
              <div className="text-[11px] font-bold text-[#a9bce0] mb-2">⚡ Current Challenge</div>
              {featured ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-[#12305f] border border-white/10 text-2xl">
                      {featured.matchHomeLogo
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={featured.matchHomeLogo} alt="" className="h-9 w-9 object-contain" />
                        : '🏆'}
                    </div>
                    <div className="min-w-0">
                      <div className="text-base font-extrabold text-white truncate">
                        {featured.matchHomeTeam} <span className="text-[#7f95bd] font-semibold">vs</span> {featured.matchAwayTeam}
                      </div>
                      <div className="text-[11px] text-[#a9bce0] truncate">
                        {featured.matchLeague || 'Football'} · {featured.challengedId ? '2 tipsters' : '1 tipster waiting'} · {featured.watchers} watching
                      </div>
                      {featured.matchKickoff && (
                        <div className="mt-1 text-[11px] text-[#dbe7ff]">
                          ⏱ {featured.status === 'active' && trulyLive.some(x => x.id === featured.id) ? 'Live now' : `Starts ${formatKickoff(featured.matchKickoff, tzSettings.timezone)}`}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="sm:border-l sm:border-white/10 sm:pl-4 flex items-center sm:flex-col gap-3 sm:gap-1 shrink-0">
                    <div className="text-center">
                      <div className="text-[10px] uppercase tracking-wider text-[#93a7ca] font-bold">Top Prize</div>
                      <div className="text-lg sm:text-xl font-black chz-gold tabular-nums">KES {(potFor(featured) || payoutFor(featured)).toLocaleString()}</div>
                    </div>
                    <button onClick={() => handleJoin(featured)} className="chz-btn-gold px-4 py-2 text-xs whitespace-nowrap">
                      {featured.status === 'pending' ? 'Join Challenge →' : 'Watch Battle →'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-[#a9bce0]">No battle is open right now. Start one and set the prize pot.</p>
                  <button onClick={handleNewChallenge} className="chz-btn-gold px-4 py-2 text-xs shrink-0">Create Challenge</button>
                </div>
              )}
            </section>

            <TopChallengers rows={leaderboard} />

            {/* Active challenges tiles */}
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="chz-sub">⭐ {pendingChallenges.length ? 'Open Challenges' : 'Active Challenges'}</h3>
                <button onClick={() => setTab(pendingChallenges.length ? 'pending' : 'active')} className="text-[11px] font-bold chz-gold hover:underline">
                  View All Challenges →
                </button>
              </div>
              {openTiles.length === 0 ? (
                <div className="chz-card p-5 text-center">
                  <p className="text-xs text-[#a9bce0]">No challenges yet. Be the first to post one.</p>
                  <button onClick={handleNewChallenge} className="chz-btn-gold mt-3 px-4 py-2 text-xs">+ New Challenge</button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
                  {openTiles.map(c => (
                    <div key={c.id} className="chz-card p-2.5 flex flex-col">
                      <div className="text-sm font-extrabold text-white leading-tight truncate">
                        {c.matchLeague ? `${c.matchLeague} Battle` : 'Tipster Battle'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#a9bce0] truncate">{c.matchHomeTeam} vs {c.matchAwayTeam}</div>
                      <div className="mt-2 text-[11px] text-[#dbe7ff]">💰 KES {(potFor(c) || c.stakeKes).toLocaleString()} pot</div>
                      <div className="mt-1 text-[10px] text-[#93a7ca]">
                        {c.status === 'pending'
                          ? `⏱ ${c.matchKickoff ? `Kick-off ${countdown(c.matchKickoff)}` : 'Waiting for opponent'}`
                          : `⚔️ ${trulyLive.some(x => x.id === c.id) ? 'Live now' : 'Awaiting result'}`}
                      </div>
                      <button onClick={() => handleJoin(c)} className="chz-btn-gold mt-3 w-full py-1.5 text-xs">
                        {c.status === 'pending' ? 'Join Now →' : 'View Battle →'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Battle list */}
            <section id="chz-battles" className="scroll-mt-16">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h3 className="chz-sub mr-auto">⚔️ {listTitle}</h3>
                <div className="flex items-center gap-1 text-[10px]">
                  {[
                    { label: 'All', value: '' },
                    { label: '⚽', value: 'football' },
                    { label: '🏀', value: 'basketball' },
                    { label: '🎾', value: 'tennis' },
                    { label: '🏏', value: 'cricket' },
                  ].map(s => (
                    <button key={s.value} onClick={() => setSportFilter(s.value)}
                      className={`rounded-full border px-2 py-0.5 font-bold transition-colors ${sportFilter === s.value ? 'border-[#ffc21e]/60 bg-[#ffc21e]/15 chz-gold' : 'border-white/10 text-[#93a7ca] hover:text-white'}`}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {isLoading && (
                <div className="flex justify-center py-16">
                  <div className="w-8 h-8 border-2 border-[#ffc21e] border-t-transparent rounded-full animate-spin" />
                </div>
              )}

              {/* History */}
              {!isLoading && tab === 'history' && (
                <div>
                  {!user ? (
                    <div className="chz-card text-center py-12 px-4">
                      <div className="text-5xl mb-3">📜</div>
                      <div className="text-base font-bold text-white mb-1">Sign in to see your history</div>
                      <p className="text-xs text-[#a9bce0] mb-4">Your past challenge results will appear here.</p>
                      <button onClick={() => openAuthModal('login')} className="chz-btn-gold px-6 py-2.5 text-sm">Sign In</button>
                    </div>
                  ) : myHistory.length === 0 ? (
                    <div className="chz-card text-center py-12 px-4">
                      <div className="text-5xl mb-3">📜</div>
                      <div className="text-base font-bold text-white mb-1">No challenge history yet</div>
                      <p className="text-xs text-[#a9bce0] mb-4">Your settled challenges will appear here.</p>
                      <button onClick={handleNewChallenge} className="chz-btn-gold px-6 py-2.5 text-sm">+ Create a Challenge</button>
                    </div>
                  ) : (
                    <div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                        {[
                          { label: 'Wins', value: myStats.wins, cls: 'text-emerald-400' },
                          { label: 'Losses', value: myStats.losses, cls: 'text-rose-400' },
                          { label: 'Draws', value: myStats.draws, cls: 'text-yellow-400' },
                          { label: 'Earned', value: `KES ${myStats.earned.toLocaleString()}`, cls: 'chz-gold text-sm' },
                        ].map(s => (
                          <div key={s.label} className="chz-card p-3 text-center">
                            <div className={`text-lg font-extrabold ${s.cls}`}>{s.value}</div>
                            <div className="text-[10px] text-[#93a7ca] mt-0.5">{s.label}</div>
                          </div>
                        ))}
                      </div>
                      <div className="space-y-3">
                        {myHistory.map(c => {
                          const isMe = c.challengerId === user.id;
                          const won = c.winnerId === user.id && !c.drawRefunded;
                          const lost = c.winnerId !== null && c.winnerId !== user.id && !c.drawRefunded;
                          const draw = c.drawRefunded;
                          const opponent = isMe ? c.challenged : c.challenger;
                          return (
                            <div key={c.id} className={`rounded-xl border overflow-hidden ${
                              won ? 'border-emerald-500/30 bg-emerald-500/5' :
                              lost ? 'border-rose-500/20 bg-rose-500/5' :
                              'border-white/10 bg-[#0c1e42]'
                            }`}>
                              <div className="px-4 py-3 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 flex-1 min-w-0">
                                  <TeamLogo src={c.matchHomeLogo} name={c.matchHomeTeam} size={28} />
                                  <div className="flex-1 min-w-0">
                                    <div className="text-sm font-semibold text-white truncate">{c.matchHomeTeam} vs {c.matchAwayTeam}</div>
                                    <div className="text-xs text-[#93a7ca] truncate">{c.matchLeague} · {formatKickoff(c.matchKickoff, tzSettings.timezone)}</div>
                                  </div>
                                  <TeamLogo src={c.matchAwayLogo} name={c.matchAwayTeam} size={28} />
                                </div>
                                <div className="shrink-0 text-right">
                                  {won && <div className="text-sm font-bold text-emerald-400">🏆 Won</div>}
                                  {lost && <div className="text-sm font-bold text-rose-400">✗ Lost</div>}
                                  {draw && <div className="text-sm font-bold text-yellow-400">🤝 Draw</div>}
                                  <div className="text-xs text-[#93a7ca] mt-0.5">
                                    {c.stakeKes > 0 ? (won ? `+KES ${payoutFor(c).toLocaleString()}` : draw ? 'Refunded' : `-KES ${c.stakeKes.toLocaleString()}`) : 'Free'}
                                  </div>
                                </div>
                              </div>
                              {opponent && (
                                <div className="px-4 pb-3 flex items-center gap-2">
                                  <Avatar src={opponent.avatar ?? null} name={opponent.displayName || '?'} size={18} />
                                  <span className="text-xs text-[#93a7ca]">vs <span className="font-medium text-white">{opponent.displayName}</span></span>
                                  <span className="text-xs text-[#93a7ca] ml-auto">{new Date(c.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Empty list states */}
              {!isLoading && tab !== 'history' && sortedFiltered.length === 0 && (
                <div className="chz-card text-center py-12 px-4">
                  <div className="text-5xl mb-3">⚔️</div>
                  <div className="text-base font-bold text-white mb-1">
                    {tab === 'active' ? 'No active battles right now' : tab === 'pending' ? 'No open challenges' : tab === 'settled' ? 'No settled challenges yet' : 'No challenges yet'}
                  </div>
                  <p className="text-xs text-[#a9bce0] mb-4">
                    {tab === 'settled' ? 'Challenges settle when the match finishes.' : 'Be the first — pick a match and post a challenge.'}
                  </p>
                  {tab !== 'settled' && (
                    <button onClick={handleNewChallenge} className="chz-btn-gold px-6 py-2.5 text-sm">+ Create a Challenge</button>
                  )}
                </div>
              )}

              {/* Active tab: grouped */}
              {!isLoading && tab === 'active' && sortedFiltered.length > 0 ? (() => {
                const liveCards = sortedFiltered.filter(c => trulyLive.some(x => x.id === c.id));
                const upcomingCards = sortedFiltered.filter(c => upcomingActive.some(x => x.id === c.id));
                const inProgressCards = sortedFiltered.filter(c =>
                  !trulyLive.some(x => x.id === c.id) && !upcomingActive.some(x => x.id === c.id)
                );
                return (
                  <div className="space-y-5">
                    {liveCards.length > 0 && (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                          <span className="text-[10px] font-extrabold text-rose-400 uppercase tracking-wider">Live Now</span>
                          <div className="h-px flex-1 bg-rose-500/20" />
                        </div>
                        <div className="space-y-3">{renderCards(liveCards)}</div>
                      </div>
                    )}
                    {upcomingCards.length > 0 && (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-[10px] font-extrabold text-sky-400 uppercase tracking-wider">⏰ Upcoming</span>
                          <div className="h-px flex-1 bg-sky-500/20" />
                        </div>
                        <div className="space-y-3">{renderCards(upcomingCards)}</div>
                      </div>
                    )}
                    {inProgressCards.length > 0 && (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-[10px] font-extrabold text-[#a9bce0] uppercase tracking-wider">⏱ Awaiting Result</span>
                          <div className="h-px flex-1 bg-white/10" />
                        </div>
                        <div className="space-y-3">{renderCards(inProgressCards)}</div>
                      </div>
                    )}
                  </div>
                );
              })() : !isLoading && tab !== 'history' && sortedFiltered.length > 0 && (
                <div className="space-y-3">{renderCards(sortedFiltered)}</div>
              )}
            </section>
          </div>

          {/* ── Right ── */}
          <div className="order-3 space-y-2.5 sm:space-y-3">
            <RecentResults challenges={all} onViewAll={() => setTab('settled')} />

            {/* Earn prizes banner */}
            <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#1749c9] via-[#123a9e] to-[#0a1f52] p-3.5">
              <div className="pointer-events-none absolute -bottom-4 -right-2 text-6xl opacity-30">🎁</div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] chz-gold">Betcheza Rewards</div>
              <div className="mt-1 text-lg font-extrabold text-white leading-tight">Earn Points<br />&amp; Win Prizes!</div>
              <p className="mt-1 text-[11px] text-[#d7e6ff]">Every correct pick builds your score and your prize money.</p>
              <button onClick={handleNewChallenge} className="chz-btn-gold mt-3 px-4 py-2 text-xs">Start Now →</button>
            </section>

            {!user && (
              <div className="chz-card p-4 text-center border-[#ffc21e]/30">
                <div className="text-xl mb-1">⚔️</div>
                <div className="text-sm font-bold text-white mb-1">Join the Arena</div>
                <p className="text-[11px] text-[#a9bce0] mb-2">Sign up free to post challenges and win cash prizes.</p>
                <a href="/register" className="chz-btn-gold block py-2 text-sm">Sign Up Free</a>
              </div>
            )}
          </div>
        </div>
      </div>

      {showCreate && (
        <CreateModal
          onClose={() => { setShowCreate(false); setPrefillOpponentId(undefined); }}
          onCreated={() => mutate()}
          prefillOpponentId={prefillOpponentId}
        />
      )}
      {acceptTarget && (
        <AcceptModal challenge={acceptTarget} onClose={() => setAcceptTarget(null)}
          onAccepted={() => { mutate(); setAcceptTarget(null); }} />
      )}
    </div>
  );
}
