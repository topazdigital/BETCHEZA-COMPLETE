// ─────────────────────────────────────────────────────────────────────
// Auto competitions.
//
// Builds daily, weekly and monthly tipster competitions from the real
// fixture list, plus one gameweek competition per big league. The creator
// is idempotent: a competition with the same name that is still open is
// never created twice.
// ─────────────────────────────────────────────────────────────────────

import { getAllMatches, type UnifiedMatch } from './api/unified-sports-api';
import { addCompetition, getCompetitionsAsync, type NewCompetitionInput } from './competitions-store';

const EAT_MS = 3 * 60 * 60 * 1000; // Kenya is UTC+3 all year
const GUARD_MS = 3 * 60 * 60 * 1000; // keep matches that started up to 3 h ago

export interface AutoCompetitionResult {
  created: string[];
  skipped: string[];
  error?: string;
}

interface LeaguePool {
  label: string;
  match: RegExp;
  pool: number;
}

const LEAGUE_POOLS: LeaguePool[] = [
  { label: 'Premier League', match: /premier league|^epl$|english premier/i, pool: 25000 },
  { label: 'UEFA Champions League', match: /champions league/i, pool: 30000 },
  { label: 'La Liga', match: /la ?liga|spanish la/i, pool: 20000 },
  { label: 'Serie A', match: /\bserie a\b/i, pool: 20000 },
  { label: 'Bundesliga', match: /bundesliga/i, pool: 20000 },
  { label: 'Ligue 1', match: /ligue 1/i, pool: 15000 },
  { label: 'Europa League', match: /europa league/i, pool: 15000 },
  { label: 'Kenyan Premier League', match: /kenyan premier|fkf premier|kenya premier/i, pool: 10000 },
];

function money(amount: number): string {
  return `KES ${Math.round(amount).toLocaleString('en-KE')}`;
}

function prizeSplit(pool: number): Array<{ place: string; amount: number }> {
  return [
    { place: '1st', amount: Math.round(pool * 0.5) },
    { place: '2nd', amount: Math.round(pool * 0.3) },
    { place: '3rd', amount: Math.round(pool * 0.15) },
    { place: '4th–10th', amount: Math.round((pool * 0.05) / 7) },
  ];
}

function rulesFor(scope: string, minTips: number): string[] {
  return [
    `Open to all Betcheza members. Free to enter. This competition covers ${scope}.`,
    'Post a 1X2 tip for any match in the scope before kickoff. Late tips do not count.',
    'A correct result earns 3 points. A correct draw tip earns 4 points.',
    `Minimum ${minTips} tips to qualify for a prize.`,
    'Tie-breaker 1: most correct tips. Tie-breaker 2: highest ROI. Tie-breaker 3: earliest entry.',
    'Prizes are paid to your Betcheza wallet within 48 hours of the final match.',
  ];
}

function baseInput(
  name: string,
  description: string,
  type: NewCompetitionInput['type'],
  startDate: string,
  endDate: string,
  pool: number,
  scope: string,
  minTips: number,
  leagueName: string | null,
  roundBased: boolean,
): NewCompetitionInput {
  return {
    name,
    description,
    type,
    status: new Date(startDate).getTime() <= Date.now() ? 'active' : 'upcoming',
    startDate,
    endDate,
    prizePool: pool,
    currency: 'KES',
    entryFee: 0,
    maxParticipants: 10000,
    prizes: prizeSplit(pool),
    rules: rulesFor(scope, minTips),
    ruleConfig: [
      { type: 'min_tips', value: minTips, label: `Minimum ${minTips} tips to win`, enforceable: true },
      { type: 'kickoff_only', label: 'Tips must be posted before kickoff', enforceable: true },
      { type: 'tiebreaker', value: 'correct_tips,roi,entry_date', label: 'Correct tips → ROI → earliest entry', enforceable: false },
    ],
    sportFocus: leagueName ? 'football' : 'multi-sport',
    leagueId: null,
    leagueName,
    roundBased,
    matchKickoffFrom: roundBased ? startDate : null,
    matchKickoffTo: roundBased ? endDate : null,
  };
}

function eatDate(ms: number): Date {
  return new Date(ms + EAT_MS);
}

function fmtDay(ms: number): string {
  return eatDate(ms).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  });
}

function fmtMonth(ms: number): string {
  return eatDate(ms).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function startOfTodayEat(): number {
  const d = eatDate(Date.now());
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - EAT_MS;
}

function kickoffOf(m: UnifiedMatch): number {
  const t = m.kickoffTime ? new Date(m.kickoffTime).getTime() : 0;
  return Number.isNaN(t) ? 0 : t;
}

function inWindow(m: UnifiedMatch, from: number, to: number): boolean {
  const ko = kickoffOf(m);
  return ko > 0 && ko >= from - GUARD_MS && ko <= to;
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

/** Round a kickoff window to whole hours so small fixture shifts do not create twins. */
function windowKey(from: number, to: number): string {
  return `${fmtDay(from)}|${fmtDay(to)}`;
}

/**
 * Create the competitions that are missing. Safe to call every hour: an open
 * competition with the same name is never created again.
 */
export async function seedAutoCompetitions(): Promise<AutoCompetitionResult> {
  const created: string[] = [];
  const skipped: string[] = [];

  let matches: UnifiedMatch[] = [];
  try {
    matches = await getAllMatches();
  } catch (e) {
    return { created, skipped, error: e instanceof Error ? e.message : String(e) };
  }

  const existing = await getCompetitionsAsync();
  const openNames = new Set(
    existing.filter(c => c.status === 'active' || c.status === 'upcoming').map(c => c.name),
  );

  const now = Date.now();
  const todayStart = startOfTodayEat();
  const todayEnd = todayStart + 24 * 60 * 60 * 1000;

  const candidates: Array<{ input: NewCompetitionInput; key: string }> = [];

  // ── Daily ────────────────────────────────────────────────────────────
  const dailyMatches = matches.filter(m => inWindow(m, Math.max(todayStart, now - GUARD_MS), todayEnd));
  if (dailyMatches.length >= 3) {
    const from = Math.min(...dailyMatches.map(kickoffOf));
    const to = Math.max(...dailyMatches.map(kickoffOf));
    const name = `Daily Tipster Challenge — ${fmtDay(now)}`;
    candidates.push({
      key: `daily-${windowKey(from, to)}`,
      input: baseInput(
        name,
        `Free daily tipster contest on today's fixtures (${dailyMatches.length} matches in play). Post your 1X2 tips and climb the board. Prize pool ${money(5000)}.`,
        'daily', iso(from), iso(to + 2 * 60 * 60 * 1000), 5000,
        `all matches that kick off on ${fmtDay(now)}`, 2, null, true,
      ),
    });
  } else {
    skipped.push('daily (not enough fixtures today)');
  }

  // ── Weekly ───────────────────────────────────────────────────────────
  const weekEnd = now + 7 * 24 * 60 * 60 * 1000;
  const weeklyMatches = matches.filter(m => inWindow(m, now - GUARD_MS, weekEnd));
  if (weeklyMatches.length >= 5) {
    const from = Math.min(...weeklyMatches.map(kickoffOf));
    const to = Math.max(...weeklyMatches.map(kickoffOf));
    candidates.push({
      key: `weekly-${windowKey(from, to)}`,
      input: baseInput(
        `Weekly Tipster Challenge — ${fmtDay(from)} to ${fmtDay(to)}`,
        `A full week of football. Tip any match in the next 7 days and win from the ${money(20000)} pool.`,
        'weekly', iso(from), iso(to + 2 * 60 * 60 * 1000), 20000,
        'every match with kickoff in the next 7 days', 5, null, true,
      ),
    });
  } else {
    skipped.push('weekly (not enough fixtures this week)');
  }

  // ── Monthly ──────────────────────────────────────────────────────────
  candidates.push({
    key: `monthly-${fmtMonth(now)}`,
    input: baseInput(
      `Monthly Tipster Challenge — ${fmtMonth(now)}`,
      `The long game. Tip through ${fmtMonth(now)} and the best tipster takes the ${money(50000)} pool.`,
      'monthly', iso(todayStart), iso(todayStart + 30 * 24 * 60 * 60 * 1000), 50000,
      `all matches from ${fmtDay(now)} to the end of the month`, 10, null, false,
    ),
  });

  // ── League gameweeks ─────────────────────────────────────────────────
  // Group the next 8 days by league and post a gameweek contest for the
  // busiest ones. A league that appears later gets a contest on its own.
  const leagueEnd = now + 8 * 24 * 60 * 60 * 1000;
  const NO_LEAGUE = /friendly|women|ladies|reserve|\bii\b|\bu-?\d{2}\b|youth|academy/i;
  const byLeague = new Map<string, UnifiedMatch[]>();
  for (const m of matches) {
    const name = m.league?.name?.trim();
    if (!name || NO_LEAGUE.test(name)) continue;
    if (!inWindow(m, now - GUARD_MS, leagueEnd)) continue;
    const list = byLeague.get(name) ?? [];
    list.push(m);
    byLeague.set(name, list);
  }

  const rankedLeagues = [...byLeague.entries()]
    .filter(([, rows]) => rows.length >= 5)
    .sort((a, b) => {
      const bigA = LEAGUE_POOLS.find(l => l.match.test(a[0])) ? 1000 : 0;
      const bigB = LEAGUE_POOLS.find(l => l.match.test(b[0])) ? 1000 : 0;
      return (bigB + b[1].length) - (bigA + a[1].length);
    })
    .slice(0, 6);

  for (const [leagueName, rows] of rankedLeagues) {
    const from = Math.min(...rows.map(kickoffOf));
    const to = Math.max(...rows.map(kickoffOf));
    const pool = LEAGUE_POOLS.find(l => l.match.test(leagueName))?.pool ?? 10000;
    candidates.push({
      key: `league-${leagueName}-${windowKey(from, to)}`,
      input: baseInput(
        `${leagueName} Gameweek Challenge — ${fmtDay(from)}`,
        `${rows.length} ${leagueName} matches. Tip the round, beat the board, win from ${money(pool)}.`,
        'weekly', iso(from), iso(to + 2 * 60 * 60 * 1000), pool,
        `the ${leagueName} fixtures from ${fmtDay(from)} to ${fmtDay(to)}`, 2, leagueName, true,
      ),
    });
  }

  for (const { input } of candidates) {
    if (openNames.has(input.name)) {
      skipped.push(`${input.name} (already open)`);
      continue;
    }
    try {
      const comp = await addCompetition(input);
      openNames.add(comp.name);
      created.push(comp.name);
    } catch (e) {
      skipped.push(`${input.name} (${e instanceof Error ? e.message : 'failed'})`);
    }
  }

  if (created.length > 0) {
    console.log(`[competition-auto] created ${created.length}: ${created.join(' | ')}`);
  }

  return { created, skipped };
}
