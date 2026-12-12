/**
 * Market sanitiser.
 *
 * Provider payloads sometimes arrive in a shape the page cannot show honestly:
 * a team-total row inside the plain Over/Under market, a double-chance line
 * built with the wrong outcome words, or a book whose prices add up to an
 * impossible overround. Those rows are either moved to a market that names
 * them correctly or dropped, so the match page only shows prices a bookmaker
 * would really offer.
 */

export interface SanitizeOutcome {
  name: string;
  price: number;
  point?: number;
}

export interface SanitizeMarket {
  key: string;
  name: string;
  outcomes: SanitizeOutcome[];
  isDerived?: boolean;
}

const TEAM_TOTAL_KEY = 'team_totals';

/**
 * Markets whose outcomes are mutually exclusive, so their prices must add up
 * to roughly one book. Alternate lines (handicap, totals) and one-sided props
 * are merged across books and lines, so no overround check applies to them.
 */
const EXCLUSIVE_KEYS = new Set([
  'h2h', 'double_chance', 'btts', 'btts_and_result',
  'ht_result', 'ht_ft', 'odd_even_goals', 'win_to_nil', 'h2h_1h',
]);

function overroundLimit(outcomeCount: number): number {
  if (outcomeCount <= 2) return 1.35;
  if (outcomeCount <= 4) return 1.5;
  return 1.6;
}

function overround(outcomes: SanitizeOutcome[]): number {
  return outcomes.reduce((sum, o) => sum + 1 / o.price, 0);
}

function isPlausible(market: SanitizeMarket): boolean {
  const outcomes = market.outcomes;
  if (outcomes.length === 0) return false;

  if (EXCLUSIVE_KEYS.has(market.key) && outcomes.length > 1) {
    const sum = overround(outcomes);
    if (sum < 0.9 || sum > overroundLimit(outcomes.length)) return false;
  }

  // A correct-score book carries every scoreline. A list that only holds a few
  // longshots is a fragment and its prices cannot be trusted.
  if (market.key === 'correct_score' && overround(outcomes) < 0.5) return false;

  return true;
}

const OVER_UNDER = /^(over|under)\b/i;

/** "0_5" → "0.5", used to rebuild readable half-lines from market keys. */
function halfLine(whole: string, half: string): string {
  return `${whole}.${half}`;
}

function prettifyMarketName(key: string, name: string): string {
  const k = key.toLowerCase();
  let m = k.match(/^player_goals_(\d+)_(\d+)$/);
  if (m) return `Player Goals O/U ${halfLine(m[1], m[2])}`;
  m = k.match(/^player_goals_assists_(\d+)_(\d+)$/);
  if (m) return `Player Goals + Assists O/U ${halfLine(m[1], m[2])}`;
  m = k.match(/^player_shots_(\d+)_(\d+)$/);
  if (m) return `Player Shots O/U ${halfLine(m[1], m[2])}`;
  m = k.match(/^player_assists_(\d+)_(\d+)$/);
  if (m) return `Player Assists O/U ${halfLine(m[1], m[2])}`;
  m = k.match(/^corners_(\d+)_(\d+)$/);
  if (m) return `Total Corners O/U ${halfLine(m[1], m[2])}`;
  m = k.match(/^cards_(\d+)_(\d+)$/);
  if (m) return `Total Cards O/U ${halfLine(m[1], m[2])}`;
  if (k === 'anytime_goal_scorer') return 'Anytime Goal Scorer';
  if (k === 'first_team_to_score') return 'First Team to Score';
  if (k === 'odd_even_goals') return 'Odd/Even Goals';
  return name || key;
}

/**
 * Double chance is three outcomes: 1X, 12 and X2. Provider rows that describe a
 * different bet ("A and B") are not double chance and must not sit in it.
 */
function normaliseDoubleChance(
  market: SanitizeMarket,
  homeTeam: string,
  awayTeam: string,
): SanitizeMarket | null {
  const home = homeTeam.toLowerCase();
  const away = awayTeam.toLowerCase();
  const kept: SanitizeOutcome[] = [];

  for (const outcome of market.outcomes) {
    const text = outcome.name.toLowerCase();
    if (/\band\b|\+/.test(text)) continue; // BTTS-style row, not double chance
    let label: string | null = null;
    const hasHome = text.includes(home) || text.includes('home');
    const hasAway = text.includes(away) || text.includes('away');
    const hasDraw = /\b(tie|draw)\b/.test(text);
    if (text === '1x' || (hasHome && hasDraw)) label = '1X';
    else if (text === '12' || (hasHome && hasAway)) label = '12';
    else if (text === 'x2' || (hasDraw && hasAway)) label = 'X2';
    if (!label) return market; // unrecognised shape — leave the market alone
    kept.push({ ...outcome, name: label });
  }

  if (kept.length < 2) return null;
  return { ...market, outcomes: kept };
}

/**
 * The plain Over/Under market must only carry Over/Under rows. Team totals
 * ("Melbourne Victory 6+") arrive on the same key from some providers; move
 * them into their own market so the price stays visible but correctly labelled.
 */
function splitTeamTotals(markets: SanitizeMarket[]): SanitizeMarket[] {
  const out: SanitizeMarket[] = [];
  const teamRows: SanitizeOutcome[] = [];

  for (const market of markets) {
    if (market.key !== 'totals') {
      out.push(market);
      continue;
    }
    const totals = market.outcomes.filter(o => OVER_UNDER.test(o.name));
    const rest = market.outcomes.filter(o => !OVER_UNDER.test(o.name));
    if (rest.length) teamRows.push(...rest);
    if (totals.length) out.push({ ...market, outcomes: totals });
  }

  const plausibleTeamRows = teamRows.filter(o => o.price > 1.01);
  if (plausibleTeamRows.length) {
    out.push({
      key: TEAM_TOTAL_KEY,
      name: 'Team Total Goals',
      outcomes: plausibleTeamRows,
    });
  }

  return out;
}

/**
 * Clean a provider market list for display. Never invents a price: rows are
 * relabelled, regrouped or removed, nothing else.
 */
export function sanitizeMarkets(
  markets: SanitizeMarket[],
  teams: { homeTeam: string; awayTeam: string },
): SanitizeMarket[] {
  const cleaned: SanitizeMarket[] = [];

  for (const market of markets) {
    if (!market?.key || !market.outcomes?.length) continue;
    if (market.isDerived) continue;

    let next: SanitizeMarket | null = {
      ...market,
      name: prettifyMarketName(market.key, market.name),
      outcomes: market.outcomes.filter(
        o => o && typeof o.price === 'number' && Number.isFinite(o.price) && o.price > 1.01,
      ),
    };
    if (!next.outcomes.length) continue;

    if (next.key === 'double_chance') {
      next = normaliseDoubleChance(next, teams.homeTeam, teams.awayTeam);
    }
    if (!next) continue;
    if (!isPlausible(next)) continue;

    cleaned.push(next);
  }

  const split = splitTeamTotals(cleaned);

  // Two markets can end up on the same key after a split; merge their rows so
  // React keys stay unique and no price is lost.
  const byKey = new Map<string, SanitizeMarket>();
  for (const market of split) {
    const existing = byKey.get(market.key);
    if (!existing) {
      byKey.set(market.key, market);
      continue;
    }
    const seen = new Set(existing.outcomes.map(o => o.name.toLowerCase()));
    for (const outcome of market.outcomes) {
      if (!seen.has(outcome.name.toLowerCase())) existing.outcomes.push(outcome);
    }
  }

  return Array.from(byKey.values()).filter(m => isPlausible(m));
}
