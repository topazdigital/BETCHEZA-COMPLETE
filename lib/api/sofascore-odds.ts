/**
 * SofaScore Odds — free, no API key required.
 * Works for ALL sports SofaScore covers: tennis, cricket, basketball, etc.
 *
 * Uses the SofaScore internal event odds endpoint.
 * Routed through the CF Worker proxy (same as all other SofaScore calls)
 * to bypass cloud-IP blocks on api.sofascore.com — without CF_WORKER_URL the
 * direct call returns 403 from datacenter IPs and this module degrades to [].
 *
 * Returns an empty array silently on any error so it degrades gracefully.
 */

import { proxyFetch, isProxyConfigured } from './proxy-fetch';
import type { MatchOdds, Market } from './unified-sports-api';

export interface SofaScoreOddsLine {
  bookmaker: string;
  display: string;
  home: number;
  draw?: number;
  away: number;
}

const SS_BASE = 'https://api.sofascore.com/api/v1';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const HEADERS = {
  'User-Agent': UA,
  'Accept': 'application/json',
  'Referer': 'https://www.sofascore.com/',
};

interface SSChoice {
  name: string;
  line?: number;
  sourceOdds?: number;
  odds?: string | number;
  fractionalValue?: string;
  winning?: boolean | null;
  initialOdds?: number;
  initialFractionalValue?: string;
}

interface SSMarket {
  marketName: string;
  isLive?: boolean;
  choices?: SSChoice[];
}

interface SSOddsResponse {
  markets?: SSMarket[];
  error?: unknown;
}

// Bookmaker 1 is typically bet365; 16 is Pinnacle; 2 is Unibet; 22 is 1xBet.
const BOOKMAKER_IDS = [
  { id: 1,  display: 'bet365',  key: 'bet365' },
  { id: 16, display: 'Pinnacle', key: 'pinnacle' },
  { id: 2,  display: 'Unibet',  key: 'unibet' },
  { id: 22, display: '1xBet',   key: '1xbet' },
  { id: 8,  display: 'Betfair', key: 'betfair' },
];

// ── IP-block handling ────────────────────────────────────────────────────────
// SofaScore answers 403 to datacenter IPs. When that happens, stop hammering it
// for a while instead of firing a request per fixture on every refresh.
const BLOCK_BACKOFF_MS = 15 * 60 * 1000;
let _blockedUntil = 0;
let _blockWarned = false;

/**
 * Extract a decimal odd from a SofaScore choice object.
 *
 * `odds` is the decimal price and is tried first. `sourceOdds` is the price in
 * the feed provider's own format (fractional or American for some books), so
 * it is only a fallback and only when the value is a believable decimal price.
 */
function extractOdds(choice: SSChoice): number {
  const raw = choice.odds;
  if (typeof raw === 'number' && raw > 1) return raw;
  if (typeof raw === 'string') {
    const parsed = parseFloat(raw);
    if (!isNaN(parsed) && parsed > 1) return parsed;
  }
  if (typeof choice.sourceOdds === 'number' && choice.sourceOdds > 1 && choice.sourceOdds < 1000) {
    return choice.sourceOdds;
  }
  return 0;
}

/**
 * Fetch one bookmaker's full-time h2h line for a SofaScore event.
 * Returns null on any failure (including a 403 IP block).
 */
async function fetchBookmakerLine(
  eventId: number,
  bk: { id: number; display: string; key: string },
  hasDraw: boolean,
): Promise<SofaScoreOddsLine | null> {
  if (Date.now() < _blockedUntil) return null;

  try {
    const url = `${SS_BASE}/event/${eventId}/odds/${bk.id}/all`;
    const res = await proxyFetch(url, {
      headers: HEADERS,
      timeoutMs: 6_000,
    });

    if (!res.ok) {
      if (res.status === 403 || res.status === 429 || res.status === 451) {
        _blockedUntil = Date.now() + BLOCK_BACKOFF_MS;
        if (!_blockWarned) {
          _blockWarned = true;
          console.warn(
            `[SofaScoreOdds] SofaScore returned ${res.status} — pausing for 15 min.` +
            (isProxyConfigured()
              ? ' The CF Worker proxy is configured but still blocked; check it.'
              : ' Set CF_WORKER_URL (free Cloudflare Worker in cloudflare-worker/) to route around the IP block.'),
          );
        }
      }
      return null;
    }

    const data = await res.json() as SSOddsResponse;
    if (!data?.markets?.length) return null;

    // Find the full-time / match winner market.
    // SofaScore names it differently by sport: "Full time", "Match Winner", "Winner", etc.
    const market = data.markets.find(m => {
      const n = (m.marketName || '').toLowerCase();
      return (
        n === 'full time' ||
        n === 'match winner' ||
        n === 'winner' ||
        n === '1x2' ||
        n === 'moneyline' ||
        n === 'match result'
      );
    }) ?? data.markets[0];

    if (!market?.choices?.length) return null;

    const choices = market.choices;

    // Map by outcome name. SofaScore uses "1", "X", "2" for football and
    // "1" / "2" for no-draw sports (tennis, cricket, basketball…).
    const find = (names: string[]) =>
      choices.find(c => names.includes((c.name || '').trim()));

    const homeChoice = find(['1', 'Home', 'Player 1', 'Team 1']);
    const drawChoice = find(['X', 'Draw']);
    const awayChoice = find(['2', 'Away', 'Player 2', 'Team 2']);

    if (!homeChoice || !awayChoice) return null;

    const homeOdd = extractOdds(homeChoice);
    const awayOdd = extractOdds(awayChoice);
    if (homeOdd <= 1 || awayOdd <= 1) return null;

    const line: SofaScoreOddsLine = {
      bookmaker: bk.key,
      display: bk.display,
      home: homeOdd,
      away: awayOdd,
    };

    if (hasDraw && drawChoice) {
      const drawOdd = extractOdds(drawChoice);
      if (drawOdd > 1) line.draw = drawOdd;
    }

    return line;
  } catch {
    // Silent — caller decides whether to try the next bookmaker
    return null;
  }
}

/**
 * Fetch bookmaker h2h odds from SofaScore for a given event ID.
 * @param eventId  The numeric SofaScore event ID (from match id like "ss_12345" → 12345)
 * @param hasDraw  Whether the sport supports a draw outcome (false for tennis, cricket, etc.)
 */
export async function getSofaScoreOdds(
  eventId: number,
  hasDraw: boolean,
): Promise<SofaScoreOddsLine[]> {
  for (const bk of BOOKMAKER_IDS) {
    const line = await fetchBookmakerLine(eventId, bk, hasDraw);
    if (line) return [line];
  }
  return [];
}

// ── Per-fixture line cache ───────────────────────────────────────────────────
// Bulk list pricing must be cheap: ONE request per fixture, and a price that
// already resolved is reused for 10 minutes. That way a 3-minute index rebuild
// only pays for fixtures that are new or still unpriced.
const LINE_CACHE_MS = 10 * 60 * 1000;
const LINE_MISS_CACHE_MS = 3 * 60 * 1000;
const LINE_CACHE_MAX = 600;
const _lineCache = new Map<number, { line: SofaScoreOddsLine | null; expires: number }>();

async function getSofaScoreOddsFast(
  eventId: number,
  hasDraw: boolean,
): Promise<SofaScoreOddsLine | null> {
  const hit = _lineCache.get(eventId);
  if (hit && hit.expires > Date.now()) return hit.line;
  if (Date.now() < _blockedUntil) return null;

  // Single bookmaker on the list path — the full waterfall stays on the
  // match page, where one fixture is worth several requests.
  const line = await fetchBookmakerLine(eventId, BOOKMAKER_IDS[0], hasDraw);

  if (_lineCache.size > LINE_CACHE_MAX) _lineCache.clear();
  _lineCache.set(eventId, {
    line,
    expires: Date.now() + (line ? LINE_CACHE_MS : LINE_MISS_CACHE_MS),
  });
  return line;
}

// ── Bulk index for the match list ────────────────────────────────────────────
// The list needs prices for dozens of fixtures, not one. Fetching every event's
// odds on every refresh would be wasteful, so the result is cached briefly and
// capped to the soonest kickoffs (the cards users actually open).

const BULK_CACHE_MS = 3 * 60 * 1000;
// Cover a full match-day list, not just the first screen: the cards users see
// were previously only priced for the 24 soonest fixtures.
const BULK_MAX_EVENTS = 60;
const BULK_CONCURRENCY = 6;

let _bulkCache: Map<string, { odds: MatchOdds; markets: Market[] }> | null = null;
let _bulkCachedAt = 0;
let _bulkLoggedEmpty = false;
let _bulkLoggedCold = false;

/**
 * Build an odds index (same key shape as buildRealOddsIndex: `home_away_YYYY-MM-DD`)
 * from SofaScore, for the match list. Free and keyless, but needs the CF Worker
 * proxy on datacenter IPs.
 */
export async function buildSofaScoreOddsIndex(): Promise<Map<string, { odds: MatchOdds; markets: Market[] }>> {
  if (Date.now() < _blockedUntil) return _bulkCache ?? new Map();
  if (_bulkCache && Date.now() - _bulkCachedAt < BULK_CACHE_MS) return _bulkCache;

  const empty = () => {
    _bulkCache = new Map();
    _bulkCachedAt = Date.now();
    return _bulkCache;
  };

  let targets: Array<{ id: number; home: string; away: string; kickoff: Date; hasDraw: boolean }>;
  try {
    const { peekSofaScoreMatches } = await import('./sofascore');
    // Reuse the schedule the app already fetched for its match list. Calling
    // fetchSofaScoreMatches() here would fan out over 30+ sports × 6 days
    // (~180 requests) and cancel out the savings of the per-fixture cache.
    const all = peekSofaScoreMatches();
    if (all.length === 0) {
      // Cold day cache: the match fetch that runs next to this one fills it in
      // a few seconds. Keep any previous index and retry in 30s instead of
      // paying for a schedule we do not need.
      _bulkCachedAt = Date.now() - BULK_CACHE_MS + 30_000;
      if (!_bulkLoggedCold) {
        _bulkLoggedCold = true;
        console.log('[SofaScoreOdds] schedule not in memory yet — no schedule fetch, will retry after the match fetch');
      }
      return _bulkCache ?? new Map();
    }

    const now = Date.now();
    const from = now - 6 * 60 * 60 * 1000;   // cover matches already in play
    const to = now + 48 * 60 * 60 * 1000;    // and the next two days
    const seen = new Set<number>();
    const candidates: Array<{ id: number; home: string; away: string; kickoff: Date; hasDraw: boolean }> = [];

    for (const m of all) {
      const id = extractSofaScoreEventId(m.id);
      if (id === null || seen.has(id)) continue;
      if (m.status === 'finished' || m.status === 'cancelled' || m.status === 'postponed') continue;

      const kickoff = m.kickoffTime instanceof Date
        ? m.kickoffTime
        : new Date(m.kickoffTime as unknown as string);
      const t = kickoff.getTime();
      if (!Number.isFinite(t) || t < from || t > to) continue;
      if (!m.homeTeam?.name || !m.awayTeam?.name) continue;

      seen.add(id);
      candidates.push({
        id,
        home: m.homeTeam.name,
        away: m.awayTeam.name,
        kickoff,
        hasDraw: m.sportKey === 'soccer',
      });
    }

    if (candidates.length === 0) {
      if (!_bulkLoggedEmpty) {
        _bulkLoggedEmpty = true;
        console.warn('[SofaScoreOdds] no SofaScore fixtures available to price (schedule empty or IP blocked)');
      }
      return empty();
    }

    candidates.sort((a, b) => a.kickoff.getTime() - b.kickoff.getTime());
    targets = candidates.slice(0, BULK_MAX_EVENTS);
  } catch (err) {
    console.warn('[SofaScoreOdds] schedule lookup failed:', err);
    return empty();
  }

  // The team-name normalisation must match the lookup side exactly (aliases
  // included), so borrow it from the odds index module instead of duplicating.
  let normalize: (name: string) => string;
  try {
    const { normalizeTeamName } = await import('./unified-sports-api');
    normalize = normalizeTeamName;
  } catch {
    normalize = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  const index = new Map<string, { odds: MatchOdds; markets: Market[] }>();
  let priced = 0;

  for (let i = 0; i < targets.length; i += BULK_CONCURRENCY) {
    if (Date.now() < _blockedUntil) break;
    const chunk = targets.slice(i, i + BULK_CONCURRENCY);
    const results = await Promise.all(
      chunk.map(async e => ({ e, line: await getSofaScoreOddsFast(e.id, e.hasDraw) })),
    );

    for (const { e, line } of results) {
      if (!line) continue;

      const odds: MatchOdds = {
        home: line.home,
        away: line.away,
        bookmaker: line.bookmaker,
        lastUpdate: new Date(),
      };
      if (line.draw !== undefined) odds.draw = line.draw;

      const markets: Market[] = [{
        key: 'h2h',
        name: 'Match Result',
        outcomes: [
          { name: 'Home', price: line.home },
          ...(line.draw !== undefined ? [{ name: 'Draw', price: line.draw }] : []),
          { name: 'Away', price: line.away },
        ],
      }];

      const home = normalize(e.home);
      const away = normalize(e.away);
      if (!home || !away) continue;

      const dateKey = e.kickoff.toISOString().split('T')[0];
      // Index both orderings — sources disagree on home/away
      index.set(`${home}_${away}_${dateKey}`, { odds, markets });
      index.set(`${away}_${home}_${dateKey}`, { odds, markets });
      priced++;
    }
  }

  _bulkCache = index;
  _bulkCachedAt = Date.now();

  if (priced > 0) {
    console.log(`[SofaScoreOdds] priced ${priced}/${targets.length} fixtures for the match list`);
  } else {
    console.warn('[SofaScoreOdds] no prices returned — SofaScore reachable but no bookmaker odds for these fixtures');
  }

  return index;
}

// ── Full market book for one event ───────────────────────────────────────────
// SofaScore returns the whole book for a single request (BTTS, double chance,
// cards, corners, correct score, player props…), which is the only free way to
// show more than 1X2 / handicap / totals on the match page.

const MARKETS_CACHE_MS = 5 * 60_000;
const MARKETS_MISS_CACHE_MS = 30_000;
const _marketsCache = new Map<number, { data: SofaScoreMarketsResult | null; expires: number }>();
// One book request per event, shared by every caller. The server render and
// the client poll ask at the same time; without this the fixture is paid for
// twice and the slower answer can land last.
const _marketsInFlight = new Map<number, Promise<SofaScoreMarketsResult | null>>();

export interface SofaScoreMarketsResult {
  odds?: MatchOdds;
  markets: Market[];
  bookmaker?: string;
}

function marketKeyFromName(name: string): string {
  const key = name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return key || 'market';
}

/**
 * Every real market SofaScore publishes for one event, from one bookmaker.
 * Cached per event so repeated page views do not re-fetch the whole book.
 */
export async function getSofaScoreMarkets(
  eventId: number,
  hasDraw: boolean,
): Promise<SofaScoreMarketsResult | null> {
  const hit = _marketsCache.get(eventId);
  if (hit && hit.expires > Date.now()) return hit.data;

  const pending = _marketsInFlight.get(eventId);
  if (pending) return pending;

  const run = fetchSofaScoreMarkets(eventId, hasDraw).finally(() => {
    _marketsInFlight.delete(eventId);
  });
  _marketsInFlight.set(eventId, run);
  return run;
}

async function fetchSofaScoreMarkets(
  eventId: number,
  hasDraw: boolean,
): Promise<SofaScoreMarketsResult | null> {
  const hit = _marketsCache.get(eventId);
  if (hit && hit.expires > Date.now()) return hit.data;
  if (Date.now() < _blockedUntil) return null;

  let result: SofaScoreMarketsResult | null = null;

  for (const bk of BOOKMAKER_IDS.slice(0, 2)) {
    if (Date.now() < _blockedUntil) break;
    try {
      const res = await proxyFetch(`${SS_BASE}/event/${eventId}/odds/${bk.id}/all`, {
        headers: HEADERS,
        timeoutMs: 7_000,
      });

      if (!res.ok) {
        if (res.status === 403 || res.status === 429 || res.status === 451) {
          _blockedUntil = Date.now() + BLOCK_BACKOFF_MS;
        }
        continue;
      }

      const data = await res.json() as SSOddsResponse;
      const raw = data?.markets ?? [];
      if (raw.length === 0) continue;

      const markets: Market[] = [];
      const usedKeys = new Set<string>();
      let h2h: SofaScoreOddsLine | null = null;

      for (const m of raw) {
        const choices = (m.choices || []).filter(c => extractOdds(c) > 1);
        if (choices.length < 2) continue;

        const name = (m.marketName || 'Market').trim();
        let key = marketKeyFromName(name);
        let suffix = 2;
        while (usedKeys.has(key)) key = `${marketKeyFromName(name)}_${suffix++}`;
        usedKeys.add(key);

        const outcomes = choices.map(c => {
          const outcome: { name: string; price: number; point?: number } = {
            name: (c.name || '').trim() || 'Selection',
            price: extractOdds(c),
          };
          if (typeof c.line === 'number') outcome.point = c.line;
          return outcome;
        });

        markets.push({ key, name, outcomes });

        // Lift the full-time 1X2 out of the same response for the price bar.
        if (!h2h && /^(full time|match winner|1x2|match result|moneyline)$/i.test(name)) {
          const find = (names: string[]) => choices.find(c => names.includes((c.name || '').trim()));
          const homeChoice = find(['1', 'Home', 'Player 1', 'Team 1']);
          const awayChoice = find(['2', 'Away', 'Player 2', 'Team 2']);
          const drawChoice = find(['X', 'Draw']);
          if (homeChoice && awayChoice) {
            const line: SofaScoreOddsLine = {
              bookmaker: bk.key,
              display: bk.display,
              home: extractOdds(homeChoice),
              away: extractOdds(awayChoice),
            };
            const drawOdd = drawChoice ? extractOdds(drawChoice) : 0;
            if (hasDraw && drawOdd > 1) line.draw = drawOdd;
            h2h = line;
          }
        }
      }

      if (markets.length === 0) continue;

      result = { markets, bookmaker: bk.key };
      if (h2h) {
        const odds: MatchOdds = {
          home: h2h.home,
          away: h2h.away,
          bookmaker: h2h.bookmaker,
          lastUpdate: new Date(),
        };
        if (h2h.draw !== undefined) odds.draw = h2h.draw;
        result.odds = odds;
      }
      break;
    } catch {
      // try the next bookmaker
    }
  }

  _marketsCache.set(eventId, {
    data: result,
    expires: Date.now() + (result ? MARKETS_CACHE_MS : MARKETS_MISS_CACHE_MS),
  });

  return result;
}

/**
 * Extract the numeric SofaScore event ID from a Betcheza match ID.
 * SofaScore matches have IDs in the format: "ss_12345678"
 * Returns null for non-SofaScore matches.
 */
export function extractSofaScoreEventId(matchId: string): number | null {
  const m = matchId.match(/^ss_(\d+)$/);
  if (!m) return null;
  const id = parseInt(m[1], 10);
  return Number.isFinite(id) ? id : null;
}
