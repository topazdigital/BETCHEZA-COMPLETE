import type { Metadata } from 'next';
import Link from 'next/link';
import { getSettledJackpots } from '@/lib/jackpot-store';
import { SUPPORTED_BOOKMAKERS } from '@/lib/jackpot-types';
import type { Jackpot, JackpotGame } from '@/lib/jackpot-types';
import { formatKES, parseAmount, shortDate } from '@/components/jackpots/jackpot-theme';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Jackpot Results & History | SportPesa Betika Odibets Betin Mozzartbet — Betcheza Kenya',
  description: 'View past jackpot results, winning combinations and payouts for SportPesa Mega Jackpot, Betika Grand Jackpot, Odibets Jackpot Bonanza, Betin and Mozzartbet. Check if our AI predictions matched the settled outcomes.',
  keywords: [
    'jackpot results Kenya', 'SportPesa jackpot results', 'Betika jackpot results',
    'SportPesa mega jackpot results today', 'Betika grand jackpot results today',
    'Odibets jackpot results', 'Odibets jackpot bonanza results', 'Betin jackpot results',
    'Mozzartbet jackpot results', 'jackpot winning combinations Kenya',
    'jackpot history Kenya', 'settled jackpot outcomes', 'jackpot prediction accuracy Kenya',
    'did I win jackpot Kenya', 'jackpot results checker Kenya', 'previous jackpot results Kenya',
    'SportPesa midweek jackpot results', 'Betika midweek jackpot results',
    'jackpot payout Kenya', 'jackpot winner Kenya today',
  ],
  openGraph: {
    title: 'Jackpot Results & History | Betcheza Kenya',
    description: 'Past jackpot results and winning combinations for SportPesa, Betika, Odibets, Betin and Mozzartbet Kenya.',
    url: 'https://www.betcheza.co.ke/jackpots/results',
    type: 'website',
    siteName: 'Betcheza',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Jackpot Results & History | Betcheza Kenya',
    description: 'Past jackpot results for SportPesa, Betika, Odibets, Betin and Mozzartbet Kenya.',
    site: '@betcheza',
  },
  alternates: { canonical: 'https://www.betcheza.co.ke/jackpots/results' },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-snippet': -1, 'max-image-preview': 'large' } },
};

function ResultBadge({ result }: { result?: '1' | 'X' | '2' }) {
  if (!result) return null;
  const colors: Record<string, string> = {
    '1': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    'X': 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
    '2': 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  };
  return (
    <span className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[10px] font-bold ${colors[result]}`}>
      {result}
    </span>
  );
}

function OutcomeBadge({ game, isSettled }: { game: JackpotGame; isSettled: boolean }) {
  const pick = game.aiPrediction || game.prediction;
  if (!isSettled) return null;
  if (!game.result) {
    return <span className="shrink-0 rounded-full border border-white/15 bg-white/5 px-1.5 py-0.5 text-[9px] font-bold text-[#93a7ca]">PPD</span>;
  }
  if (!pick) return null;
  const won = pick.length === 1 ? pick === game.result : pick.includes(game.result);
  return won ? (
    <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">✓ WON</span>
  ) : (
    <span className="shrink-0 rounded-full border border-rose-500/30 bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold text-rose-400">✗ LOST</span>
  );
}

function GameResultRow({ game, index, isSettled }: { game: JackpotGame; index: number; isSettled: boolean }) {
  const pick = game.aiPrediction || game.prediction;
  const isPostponed = isSettled && !game.result;
  return (
    <div className={`flex items-center gap-2 border-b border-white/5 py-1.5 text-[11px] last:border-0 ${isPostponed ? 'opacity-60' : ''}`}>
      <span className="w-4 shrink-0 font-mono text-[10px] text-[#7f95bd]">{index + 1}.</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-1">
          <span className="font-semibold text-white">{game.home}</span>
          <span className="text-[10px] text-[#7f95bd]">vs</span>
          <span className="font-semibold text-white">{game.away}</span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-2">
          {game.league && <span className="text-[9px] text-[#93a7ca]">{game.league}</span>}
          {pick && (
            <span className="text-[9px] text-[#93a7ca]">
              Picked: <span className="font-bold text-white">{pick}</span>
            </span>
          )}
        </div>
      </div>
      {game.homeScore !== undefined && game.awayScore !== undefined ? (
        <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
          {game.homeScore}–{game.awayScore}
        </span>
      ) : isPostponed ? (
        <span className="shrink-0 text-[9px] italic text-[#93a7ca]">Postponed</span>
      ) : null}
      <ResultBadge result={game.result} />
      <OutcomeBadge game={game} isSettled={isSettled} />
    </div>
  );
}

function JackpotResultCard({ jackpot }: { jackpot: Jackpot }) {
  const bk = SUPPORTED_BOOKMAKERS.find((b) => b.slug === jackpot.bookmakerSlug);
  const result = jackpot.result;
  const gamesWithResults = jackpot.games.filter((g) => g.result);
  const correctPredictions = jackpot.games.filter((g) => g.result && g.aiPrediction === g.result).length;
  const accuracy = gamesWithResults.length > 0 ? Math.round((correctPredictions / gamesWithResults.length) * 100) : null;

  return (
    <section className="jp-card overflow-hidden">
      <div className="h-1" style={{ background: bk?.color || '#64748b' }} />
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[10px] font-black text-white" style={{ background: bk?.color || '#64748b' }}>
            {jackpot.bookmakerName.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-[13px] font-bold text-white">{jackpot.title}</h2>
            <p className="text-[10px] text-[#93a7ca]">
              Settled {shortDate(result?.settledAt || jackpot.updatedAt)}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[9px] font-bold text-[#cfe0ff]">Settled</span>
      </div>

      <div className="space-y-2 px-3 py-2.5 sm:px-4">
        {result && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-center">
              <p className="text-[9px] uppercase tracking-wide text-[#93a7ca]">Jackpot Pool</p>
              <p className="mt-0.5 text-xs font-extrabold jp-gold tabular-nums">{formatKES(parseAmount(jackpot.jackpotAmount))}</p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-center">
              <p className="text-[9px] uppercase tracking-wide text-[#93a7ca]">Winners</p>
              <p className="mt-0.5 text-xs font-extrabold text-emerald-400 tabular-nums">{result.winnersCount}</p>
            </div>
            {result.prizePerWinner && (
              <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-center">
                <p className="text-[9px] uppercase tracking-wide text-[#93a7ca]">Per Winner</p>
                <p className="mt-0.5 text-xs font-extrabold text-sky-300 tabular-nums">{formatKES(parseAmount(result.prizePerWinner))}</p>
              </div>
            )}
            {accuracy !== null && (
              <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-center">
                <p className="text-[9px] uppercase tracking-wide text-[#93a7ca]">AI Accuracy</p>
                <p className="mt-0.5 text-xs font-extrabold text-violet-300 tabular-nums">{accuracy}%</p>
              </div>
            )}
          </div>
        )}

        {result?.winningCombination && (
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
            <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wide text-[#93a7ca]">Winning Combination</p>
            <div className="flex flex-wrap gap-1">
              {result.winningCombination.split(/\s+/).map((pick, i) => (
                <span
                  key={i}
                  className={`inline-flex h-6 w-6 items-center justify-center rounded border text-[10px] font-bold ${
                    pick === '1' ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                      : pick === 'X' ? 'border-yellow-500/30 bg-yellow-500/15 text-yellow-300'
                        : pick === '2' ? 'border-sky-500/30 bg-sky-500/15 text-sky-300'
                          : 'border-white/15 bg-white/5 text-[#a9bce0]'
                  }`}
                >
                  {pick}
                </span>
              ))}
            </div>
          </div>
        )}

        {result?.notes && <p className="text-[10px] italic text-[#93a7ca]">{result.notes}</p>}

        {jackpot.games.length > 0 && (
          <details className="group">
            <summary className="flex cursor-pointer select-none items-center gap-1.5 text-[11px] font-bold text-[#cfe0ff] hover:text-white">
              <span>View all {jackpot.games.length} match results</span>
              <span className="text-[#93a7ca] group-open:hidden">▸</span>
              <span className="hidden text-[#93a7ca] group-open:inline">▾</span>
            </summary>
            <div className="mt-2 rounded-lg border border-white/10 bg-white/[0.02] p-2">
              {jackpot.games.map((game, idx) => (
                <GameResultRow key={game.id || idx} game={game} index={idx} isSettled={jackpot.status === 'settled'} />
              ))}
            </div>
          </details>
        )}
      </div>
    </section>
  );
}

interface BookmakerStats {
  slug: string;
  name: string;
  color: string;
  totalJackpots: number;
  totalGames: number;
  correctPredictions: number;
  accuracy: number;
}

function AccuracyTracker({ settled }: { settled: Jackpot[] }) {
  const statsBySlug = new Map<string, BookmakerStats>();

  for (const jackpot of settled) {
    const bk = SUPPORTED_BOOKMAKERS.find((b) => b.slug === jackpot.bookmakerSlug);
    if (!bk) continue;
    const existing = statsBySlug.get(jackpot.bookmakerSlug) || {
      slug: bk.slug, name: bk.name, color: bk.color,
      totalJackpots: 0, totalGames: 0, correctPredictions: 0, accuracy: 0,
    };
    const gamesWithResults = jackpot.games.filter((g) => g.result && g.aiPrediction);
    existing.totalJackpots++;
    existing.totalGames += gamesWithResults.length;
    existing.correctPredictions += gamesWithResults.filter((g) => g.aiPrediction === g.result).length;
    statsBySlug.set(jackpot.bookmakerSlug, existing);
  }

  const stats = Array.from(statsBySlug.values())
    .map((s) => ({ ...s, accuracy: s.totalGames > 0 ? Math.round((s.correctPredictions / s.totalGames) * 100) : 0 }))
    .sort((a, b) => b.accuracy - a.accuracy);

  if (stats.length === 0) return null;

  const overallTotal = stats.reduce((sum, s) => sum + s.totalGames, 0);
  const overallCorrect = stats.reduce((sum, s) => sum + s.correctPredictions, 0);
  const overallAccuracy = overallTotal > 0 ? Math.round((overallCorrect / overallTotal) * 100) : 0;

  return (
    <section className="jp-card p-3 sm:p-4">
      <div className="mb-2 flex items-center gap-2">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-violet-500/15 text-sm">🧠</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[12px] font-bold text-white">AI Prediction Accuracy Tracker</h2>
          <p className="text-[10px] text-[#93a7ca]">Historical performance across all settled jackpots</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-lg font-black text-violet-300 tabular-nums">{overallAccuracy}%</p>
          <p className="text-[9px] text-[#93a7ca]">{overallCorrect}/{overallTotal} correct</p>
        </div>
      </div>
      <div className="space-y-2">
        {stats.map((s) => (
          <div key={s.slug}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="grid h-4 w-6 shrink-0 place-items-center rounded text-[8px] font-black text-white" style={{ background: s.color }}>
                  {s.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="truncate text-[11px] font-medium text-white">{s.name}</span>
                <span className="shrink-0 text-[9px] text-[#93a7ca]">{s.totalJackpots} jackpot{s.totalJackpots !== 1 ? 's' : ''}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="text-[9px] text-[#93a7ca]">{s.correctPredictions}/{s.totalGames}</span>
                <span className="text-[11px] font-bold tabular-nums" style={{ color: s.color }}>{s.accuracy}%</span>
              </div>
            </div>
            <div className="jp-bar">
              <i style={{ width: `${s.accuracy}%`, background: s.color }} />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 border-t border-white/10 pt-2 text-[9px] text-[#93a7ca]">
        Accuracy from {settled.length} settled jackpot{settled.length !== 1 ? 's' : ''} · {overallTotal} predictions
      </p>
    </section>
  );
}

function StatsBanner({ settled }: { settled: Jackpot[] }) {
  const totalWinners = settled.reduce((sum, j) => sum + (j.result?.winnersCount || 0), 0);
  const totalPrize = settled.reduce((sum, j) => sum + parseAmount(j.jackpotAmount), 0);
  const gamesWithAI = settled.flatMap((j) => j.games.filter((g) => g.result && g.aiPrediction));
  const correct = gamesWithAI.filter((g) => g.aiPrediction === g.result).length;
  const overallAccuracy = gamesWithAI.length > 0 ? Math.round((correct / gamesWithAI.length) * 100) : null;

  const items = [
    { label: 'Jackpots Settled', value: String(settled.length), cls: 'text-white' },
    { label: 'Total Winners', value: totalWinners.toLocaleString(), cls: 'text-emerald-400' },
    { label: 'Total Prize Pool', value: formatKES(totalPrize), cls: 'jp-gold' },
    { label: 'AI Accuracy', value: overallAccuracy !== null ? `${overallAccuracy}%` : '—', cls: 'text-violet-300' },
  ];

  return (
    <section className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
      {items.map((s) => (
        <div key={s.label} className="jp-card px-2.5 py-2 text-center">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-[#93a7ca]">{s.label}</p>
          <p className={`mt-0.5 text-base font-black tabular-nums ${s.cls}`}>{s.value}</p>
        </div>
      ))}
    </section>
  );
}

export default async function JackpotResultsPage() {
  const settled = getSettledJackpots();

  return (
    <div id="jp" className="-mt-3 sm:-mt-4">
      <div className="mx-auto max-w-[1440px] space-y-2.5 px-2 py-3 sm:space-y-3 sm:px-4 sm:py-5">

        {/* ── Hero ── */}
        <section className="jp-hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/jackpots/hero.jpg" alt="" aria-hidden="true" className="jp-hero-img" />
          <div className="jp-hero-shade" />
          <div className="relative z-10 flex min-h-[130px] flex-col justify-between gap-3 px-4 py-4 sm:min-h-[160px] sm:flex-row sm:items-center sm:px-8 sm:py-6">
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] jp-gold sm:text-xs">Betcheza Jackpots</div>
              <h1 className="mt-1 text-[24px] font-black leading-none text-white sm:text-4xl xl:text-5xl">
                Jackpot <span className="jp-gold">Results</span>
              </h1>
              <p className="mt-1 text-xs font-semibold text-[#d7e6ff] sm:text-base">
                Settled outcomes, winning combinations and AI accuracy.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link href="/jackpots" className="jp-btn-gold px-3 py-2 text-[11px]">🏆 Active Jackpots</Link>
            </div>
          </div>
        </section>

        {settled.length > 0 && <StatsBanner settled={settled} />}

        {/* Bookmaker filter */}
        <div className="flex flex-wrap gap-1.5">
          <Link href="/jackpots/results" className="rounded-full border border-[#ffc21e]/50 bg-[#ffc21e]/15 px-2.5 py-1 text-[10px] font-bold jp-gold">
            All Bookmakers
          </Link>
          {SUPPORTED_BOOKMAKERS.map((bk) => (
            <Link
              key={bk.slug}
              href={`/jackpots/results?bookmaker=${bk.slug}`}
              className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-[#dbe7ff] hover:bg-white/10"
            >
              {bk.name}
            </Link>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-2.5 sm:space-y-3">
            {settled.length === 0 ? (
              <div className="jp-card px-4 py-10 text-center">
                <div className="text-3xl">🕒</div>
                <h2 className="mt-2 text-sm font-bold text-white">No settled jackpots yet</h2>
                <p className="mx-auto mt-1 max-w-xs text-xs text-[#93a7ca]">
                  Results appear here once jackpots are settled after all matches are played.
                </p>
                <Link href="/jackpots" className="jp-btn-gold mt-3 px-4 py-1.5 text-xs">View active jackpots</Link>
              </div>
            ) : (
              settled.map((jackpot) => <JackpotResultCard key={jackpot.id} jackpot={jackpot} />)
            )}
          </div>

          <aside className="space-y-2.5 sm:space-y-3">
            {settled.length > 0 && <AccuracyTracker settled={settled} />}

            <section className="jp-card p-3">
              <h3 className="jp-title mb-2">🔗 Jackpot Pages</h3>
              <div className="flex flex-wrap gap-1.5">
                {SUPPORTED_BOOKMAKERS.map((bk) => (
                  <Link
                    key={bk.slug}
                    href={`/jackpots/${bk.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-[#dbe7ff] hover:bg-white/10"
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: bk.color }} />
                    {bk.name}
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
          <strong className="text-[#dbe7ff]">Disclaimer:</strong> AI predictions are for information only. Past results do not guarantee future outcomes.
          Play responsibly. Kenya helpline <strong className="text-[#dbe7ff]">0800 723 253</strong> (free, 24/7).
        </p>
      </div>
    </div>
  );
}
