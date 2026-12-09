/**
 * SharpAPI (sharpapi.io) adapter.
 *
 * Provides real-time odds from DraftKings & FanDuel (free tier).
 * Used as a supplementary odds source when The Odds API or SportsGameOdds
 * don't have coverage for a match.
 *
 * Market availability and bookmaker coverage depend on the account's plan
 * and the event. The event-odds endpoint returns all rows available to it.
 *
 * Auth: X-API-Key header  OR  Authorization: Bearer <key>
 * Base URL: https://api.sharpapi.io/api/v1
 */

import { getApiKey } from '@/lib/api-keys';
import type { MatchOdds, Market } from './unified-sports-api';

const BASE = 'https://api.sharpapi.io/api/v1';

// ── Cache ────────────────────────────────────────────────────────────────────
// 30-min TTL. Free tier has 60s data delay anyway, and longer TTL prevents
// the "restart storm" pattern: PM2 restart → cache cleared → 10+ API calls
// before cache warms → rate limit hit → 429s logged every restart.
const CACHE_TTL_MS = 30 * 60 * 1000;

// ── Rate limit gate ──────────────────────────────────────────────────────────
// The free plan allows only 12 requests per minute. The server used to fire a
// name search per team (and an odds call per fixture) from the cron warm sweep
// and from every match page, so a burst answered 429 for the rest of the
// minute and every fixture lost its deep book. Requests now leave one at a
// time with a fixed gap, so the plan limit is never passed.
const MIN_REQUEST_GAP_MS = 5_200;
const MAX_QUEUE_WAIT_MS = 15_000;
let _nextSlotAt = 0;
// A visitor request must never queue behind the warm sweep. The sweep leaves
// its place as soon as a page request asks for a slot.
let _interactiveWaiting = 0;

export type SharpPriority = 'interactive' | 'background';

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function takeSlot(priority: SharpPriority = 'interactive'): Promise<boolean> {
  if (priority === 'background') {
    const deadline = Date.now() + MAX_QUEUE_WAIT_MS;
    while (Date.now() < _nextSlotAt) {
      // A page needs this slot: give it up and try again on the next sweep.
      if (_interactiveWaiting > 0 || Date.now() > deadline) return false;
      await sleep(250);
    }
    _nextSlotAt = Math.max(Date.now(), _nextSlotAt) + MIN_REQUEST_GAP_MS;
    return true;
  }

  _interactiveWaiting++;
  try {
    const now = Date.now();
    const slot = Math.max(now, _nextSlotAt);
    if (slot - now > MAX_QUEUE_WAIT_MS) return false;
    _nextSlotAt = slot + MIN_REQUEST_GAP_MS;
    if (slot > now) await sleep(slot - now);
    return true;
  } finally {
    _interactiveWaiting--;
  }
}

// ── Circuit breaker ───────────────────────────────────────────────────────────
// Authentication failures affect every endpoint; rate limits are temporary.
// A 400 is request-specific, so it must not disable unrelated valid endpoints.
let _backoffUntil = 0;

function isCircuitOpen(): boolean {
  if (_backoffUntil && Date.now() < _backoffUntil) return true;
  _backoffUntil = 0;
  return false;
}

function tripCircuit(reason: 'auth' | '429') {
  // A 429 is now a rare event because requests are spaced out. One minute is
  // enough to let the sliding window clear; ten minutes used to hide the deep
  // book from every fixture for the rest of the hour.
  const ms = reason === 'auth' ? 2 * 60 * 60 * 1000 : 60 * 1000;
  _backoffUntil = Date.now() + ms;
  _nextSlotAt = 0;
}

interface CacheEntry<T> {
  data: T;
  ts: number;
  ttlMs?: number;
}
const cache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const e = cache.get(key) as CacheEntry<T> | undefined;
  if (!e) return null;
  if (Date.now() - e.ts > (e.ttlMs ?? CACHE_TTL_MS)) { cache.delete(key); return null; }
  return e.data;
}

function setCached<T>(key: string, data: T, ttlMs?: number): void {
  cache.set(key, { data, ts: Date.now(), ttlMs });
}

/** Current SharpAPI event and flat odds response fields. */
interface SharpApiEvent {
  id: string;
  sport?: string;
  league?: string;
  home_team: string;
  away_team: string;
  start_time?: string;
  status?: string;
  markets?: string[];
  market_count?: number;
}

interface SharpApiOddsRow {
  id?: string;
  event_id?: string;
  sport?: string;
  league?: string;
  home_team: string;
  away_team: string;
  market_type: string;
  market_label?: string;
  sportsbook: string;
  selection: string;
  selection_type?: string;
  odds_decimal?: number | string | null;
  odds_american?: number | string | null;
  line?: number | string | null;
  player_name?: string | null;
  event_start_time?: string;
}

interface SharpApiCollection<T> {
  data?: T[];
  pagination?: { count?: number; total?: number; next_cursor?: string | null };
}

// ── Internal fetch ───────────────────────────────────────────────────────────
async function sharpFetch<T>(
  path: string,
  params: Record<string, string> = {},
  priority: SharpPriority = 'interactive',
): Promise<T | null> {
  if (isCircuitOpen()) return null;

  const apiKey = await getApiKey('sharp_api_key');
  if (!apiKey) return null;

  const url = new URL(`${BASE}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  if (!(await takeSlot(priority))) return null;
  if (isCircuitOpen()) return null;

  try {
    const res = await fetch(url.toString(), {
      headers: { 'X-API-Key': apiKey },
      signal: AbortSignal.timeout(8_000),
      next: { revalidate: 0 },
    } as RequestInit);

    if (res.status === 401) {
      console.warn('[SharpAPI] Invalid API key — disabling for 2h');
      tripCircuit('auth');
      return null;
    }
    if (res.status === 429) {
      console.warn('[SharpAPI] Rate limit hit — backing off 10 min');
      tripCircuit('429');
      return null;
    }
    if (res.status === 400) {
      console.warn(`[SharpAPI] HTTP 400 for ${path}; request rejected`);
      return null;
    }
    if (!res.ok) {
      console.warn(`[SharpAPI] HTTP ${res.status} for ${path}`);
      return null;
    }
    return (await res.json()) as T;
  } catch (e) {
    console.warn('[SharpAPI] Fetch error:', e);
    return null;
  }
}

function marketKeyLabel(key: string): string {
  const map: Record<string, string> = {
    h2h: 'Match Winner',
    spreads: 'Point Spread',
    totals: 'Over/Under',
    outrights: 'Outright Winner',
    btts: 'Both Teams to Score',
    double_chance: 'Double Chance',
    draw_no_bet: 'Draw No Bet',
    correct_score: 'Correct Score',
    ht_result: 'Half-Time Result',
    ht_ft: 'Half-Time / Full-Time',
    asian_handicap: 'Asian Handicap',
  };
  const lineMarket = key.match(/^(totals|corners)_((?:m)?\d+(?:_\d+)?)$/);
  if (lineMarket) {
    const line = lineMarket[2].replace(/^m/, '-').replace('_', '.');
    return lineMarket[1] === 'corners' ? `Total Corners O/U ${line}` : `Over/Under ${line}`;
  }
  return map[key] || key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

// Keep in sync with TEAM_NAME_ALIASES in unified-sports-api.ts and sportsgameodds.ts
const TEAM_NAME_ALIASES: Record<string, string> = {
  hearts: 'heartofmidlothian',
  hibs: 'hibernian',
  wolves: 'wolverhampton',
  spurs: 'tottenham',
  tottenhamspur: 'tottenham',
  tottenhamhotspur: 'tottenham',
  manunited: 'manchesterunited',
  manutd: 'manchesterunited',
  manchesterutd: 'manchesterunited',
  mancity: 'manchestercity',
  westbrom: 'westbromwichalbion',
  westbromwich: 'westbromwichalbion',
  atletico: 'atleticomadrid',
  atleticomadrid: 'atleticomadrid',
  atleticdemadrid: 'atleticomadrid',
  dortmund: 'borussiadortmund',
  internacionalrs: 'internacional',
  athleticclub: 'athleticbilbao',
};

function normalizeTeam(name: string): string {
  const stripped = name
    .toLowerCase()
    .replace(/\b(fc|cf|sc|afc|cfc|acf|ac|as|ss|bsc|fk|sk|rc|club|the)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
  return TEAM_NAME_ALIASES[stripped] ?? stripped;
}

function sharpSportSlug(sportSlug: string): string | undefined {
  const sport = sportSlug.toLowerCase().replace(/_/g, '-');
  const known: Record<string, string> = {
    football: 'soccer',
    soccer: 'soccer',
    basketball: 'basketball',
    baseball: 'baseball',
    tennis: 'tennis',
    cricket: 'cricket',
    'american-football': 'football',
    americanfootball: 'football',
    'ice-hockey': 'hockey',
    hockey: 'hockey',
    rugby: 'rugby_union',
    'rugby-league': 'rugby_league',
    volleyball: 'volleyball',
    'table-tennis': 'table_tennis',
    mma: 'mma',
    boxing: 'boxing',
    golf: 'golf',
    darts: 'darts',
    snooker: 'snooker',
    esports: 'esports',
  };
  return known[sport];
}

function decimalOdds(row: SharpApiOddsRow): number | null {
  const decimal = Number(row.odds_decimal);
  if (Number.isFinite(decimal) && decimal > 1) return decimal;

  const american = Number(row.odds_american);
  if (!Number.isFinite(american) || american === 0) return null;
  const converted = american > 0 ? 1 + american / 100 : 1 + 100 / Math.abs(american);
  return Number.isFinite(converted) && converted > 1 ? converted : null;
}

function lineValue(row: SharpApiOddsRow): number | undefined {
  if (row.line === undefined || row.line === null || row.line === '') return undefined;
  const value = Number(row.line);
  return Number.isFinite(value) ? value : undefined;
}

function lineToken(value: number): string {
  const abs = Math.abs(value).toString().replace('.', '_');
  return `${value < 0 ? 'm' : ''}${abs}`;
}

function sharpMarketKey(row: SharpApiOddsRow, sportSlug: string): string {
  const raw = row.market_type.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_');
  const line = lineValue(row);
  const isSoccer = ['soccer', 'football'].includes(sportSlug.toLowerCase());

  if (['h2h', 'moneyline', 'match_winner', 'three_way_moneyline', 'three_way_result'].includes(raw)) return 'h2h';
  if (raw.includes('btts') || raw.includes('both_teams_to_score')) return 'btts';
  if (raw.includes('double_chance')) return 'double_chance';
  if (raw.includes('draw_no_bet')) return 'draw_no_bet';
  if (raw.includes('correct_score')) return 'correct_score';
  if (raw.includes('half_time_full_time') || raw.includes('halftime_fulltime')) return 'ht_ft';
  if (raw.includes('half_time_result') || raw.includes('halftime_result')) return 'ht_result';
  if (raw.includes('first_team_to_score')) return 'first_team_to_score';
  if (raw.includes('odd_even')) return 'odd_even_goals';
  if (raw.includes('clean_sheet')) return raw.includes('away') ? 'clean_sheet_away' : 'clean_sheet_home';
  if (raw.includes('corner') && line !== undefined) return `corners_${lineToken(line)}`;
  if (raw.includes('asian_handicap')) return 'asian_handicap';
  if (raw.includes('spread') || raw.includes('handicap')) return isSoccer ? 'asian_handicap' : 'spreads';
  if (raw.includes('total') || raw.includes('over_under')) {
    return line === undefined ? 'totals' : `totals_${lineToken(line)}`;
  }

  const base = raw || 'other';
  return line === undefined ? base : `${base}_${lineToken(line)}`;
}

function sharpMarketLabel(key: string, row: SharpApiOddsRow): string {
  const explicit = row.market_label?.trim();
  const line = lineValue(row);
  if (explicit) {
    if (line !== undefined && (key.startsWith('totals_') || key.startsWith('corners_')) &&
        !explicit.includes(String(line))) return `${explicit} ${line}`;
    return explicit;
  }
  if (key.startsWith('totals_') && line !== undefined) return `Over/Under ${line}`;
  if (key.startsWith('corners_') && line !== undefined) return `Total Corners O/U ${line}`;
  return marketKeyLabel(key);
}

function sharpOutcomeName(row: SharpApiOddsRow, homeTeam: string, awayTeam: string, key: string): string {
  const selectionType = (row.selection_type || '').toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const rawSelection = row.selection?.trim() || '';
  const selectionToken = rawSelection.toLowerCase();
  let name = rawSelection;

  if (['home', 'home_team', 'team_1', 'participant_1'].includes(selectionType) ||
      ['home', 'home_team', '1'].includes(selectionToken)) name = homeTeam;
  else if (['away', 'away_team', 'team_2', 'participant_2'].includes(selectionType) ||
      ['away', 'away_team', '2'].includes(selectionToken)) name = awayTeam;
  else if (['draw', 'tie'].includes(selectionType) || ['draw', 'tie', 'x'].includes(selectionToken)) name = 'Draw';
  else if (['over', 'under', 'yes', 'no'].includes(selectionType)) {
    name = selectionType[0].toUpperCase() + selectionType.slice(1);
  } else if (!name && ['home', 'away', 'draw', 'over', 'under', 'yes', 'no'].includes(selectionType)) {
    name = selectionType[0].toUpperCase() + selectionType.slice(1);
  }

  if (!name) return '';
  const line = lineValue(row);
  if (line !== undefined && (key === 'asian_handicap' || key === 'spreads')) {
    const signedLine = `${line > 0 ? '+' : ''}${line}`;
    if (!name.endsWith(signedLine)) name = `${name} ${signedLine}`;
  }
  if (row.player_name && /^player_/.test(row.market_type) &&
      !name.toLowerCase().includes(row.player_name.toLowerCase())) {
    name = `${row.player_name} — ${name}`;
  }
  return name;
}

function sharpRowsToMarkets(
  rows: SharpApiOddsRow[],
  homeTeam: string,
  awayTeam: string,
  sportSlug: string,
): Market[] {
  const markets = new Map<string, Market>();
  for (const row of rows) {
    if (!row?.market_type || !row?.selection) continue;
    const price = decimalOdds(row);
    if (!price) continue;

    const key = sharpMarketKey(row, sportSlug);
    const name = sharpOutcomeName(row, homeTeam, awayTeam, key);
    if (!name) continue;
    const point = lineValue(row);
    let market = markets.get(key);
    if (!market) {
      market = { key, name: sharpMarketLabel(key, row), outcomes: [] };
      markets.set(key, market);
    }

    const existing = market.outcomes.find(outcome =>
      outcome.name.toLowerCase() === name.toLowerCase() && outcome.point === point,
    );
    if (!existing) {
      market.outcomes.push({ name, price, ...(point !== undefined ? { point } : {}) });
    } else if (price > existing.price) {
      existing.price = price;
    }
  }
  return Array.from(markets.values()).filter(market => market.outcomes.length > 0);
}

// One request per sport and day. The free plan allows 12 requests a minute, so
// a name search per team for every fixture (the old way) burned the budget in a
// few seconds and left every page with the three core markets.
const DAY_EVENTS_TTL_MS = 15 * 60_000;
const DAY_EVENTS_PAGE_LIMIT = 200;
const DAY_EVENTS_MAX_PAGES = 3;

function pickSharpEvent(
  candidates: SharpApiEvent[],
  homeTeam: string,
  awayTeam: string,
  kickoffMs: number,
): SharpApiEvent | undefined {
  return candidates
    .filter(candidate =>
      candidate.id &&
      candidate.home_team &&
      candidate.away_team &&
      teamMatch(candidate.home_team, homeTeam) &&
      teamMatch(candidate.away_team, awayTeam) &&
      candidate.start_time &&
      Number.isFinite(new Date(candidate.start_time).getTime()) &&
      Math.abs(new Date(candidate.start_time).getTime() - kickoffMs) <= 48 * 60 * 60 * 1000,
    )
    .sort((a, b) =>
      Math.abs(new Date(a.start_time!).getTime() - kickoffMs) -
      Math.abs(new Date(b.start_time!).getTime() - kickoffMs),
    )[0];
}

/**
 * Return the events of one sport and day, or `null` when the provider gave no
 * answer (rate limit, timeout, circuit open). `null` matters: an empty array is
 * a real answer and may be cached, a missing answer must never be cached as
 * "this fixture has no event", or that fixture keeps the core markets only.
 */
async function sharpEventsForDay(
  dateKey: string,
  apiSport: string | undefined,
  priority: SharpPriority = 'interactive',
): Promise<SharpApiEvent[] | null> {
  const cacheKey = `sharpapi-day-events:${dateKey}:${apiSport || 'all'}`;
  const cached = getCached<SharpApiEvent[]>(cacheKey);
  if (cached) return cached;

  const events: SharpApiEvent[] = [];
  let answered = false;
  for (let page = 0; page < DAY_EVENTS_MAX_PAGES; page++) {
    const params: Record<string, string> = {
      date: dateKey,
      limit: String(DAY_EVENTS_PAGE_LIMIT),
      offset: String(page * DAY_EVENTS_PAGE_LIMIT),
    };
    if (apiSport) params.sport = apiSport;
    const result = await sharpFetch<SharpApiCollection<SharpApiEvent>>('events', params, priority);
    if (result === null) break;
    answered = true;
    const rows = Array.isArray(result.data) ? result.data : [];
    events.push(...rows);
    if (rows.length < DAY_EVENTS_PAGE_LIMIT) break;
  }

  if (!answered) return null;
  setCached(cacheKey, events, events.length ? DAY_EVENTS_TTL_MS : 2 * 60_000);
  return events;
}

async function searchSharpEvents(
  query: string,
  apiSport: string | undefined,
  priority: SharpPriority = 'interactive',
): Promise<SharpApiEvent[] | null> {
  const params: Record<string, string> = { q: query, limit: '200' };
  if (apiSport) params.sport = apiSport;
  const result = await sharpFetch<SharpApiCollection<SharpApiEvent>>('events', params, priority);
  if (result === null) return null;
  return Array.isArray(result.data) ? result.data : [];
}

// Two callers (the page and the bookmaker lines) ask for the same fixture at
// the same time. Share the answer so the request budget is spent once.
const _rowsInFlight = new Map<string, Promise<SharpApiOddsRow[]>>();

async function fetchSharpApiEventRowsForMatch(
  homeTeam: string,
  awayTeam: string,
  kickoffIso: string,
  sportSlug = 'soccer',
  priority: SharpPriority = 'interactive',
): Promise<SharpApiOddsRow[]> {
  const kickoffMs = new Date(kickoffIso).getTime();
  if (!Number.isFinite(kickoffMs)) return [];

  const apiSport = sharpSportSlug(sportSlug);
  const dateKey = new Date(kickoffMs).toISOString().slice(0, 10);
  const cacheKey = `sharpapi-event-rows:${normalizeTeam(homeTeam)}:${normalizeTeam(awayTeam)}:${dateKey}:${apiSport || 'all'}`;
  const cached = getCached<SharpApiOddsRow[]>(cacheKey);
  if (cached) return cached;
  const running = _rowsInFlight.get(cacheKey);
  if (running) return running;

  const run = loadSharpApiEventRows(homeTeam, awayTeam, kickoffMs, apiSport, cacheKey, priority)
    .finally(() => _rowsInFlight.delete(cacheKey));
  _rowsInFlight.set(cacheKey, run);
  return run;
}

async function loadSharpApiEventRows(
  homeTeam: string,
  awayTeam: string,
  kickoffMs: number,
  apiSport: string | undefined,
  cacheKey: string,
  priority: SharpPriority = 'interactive',
): Promise<SharpApiOddsRow[]> {
  if (!(await getApiKey('sharp_api_key'))) return [];

  // True once any provider request came back. When it stays false the lookup
  // never really ran (rate limit or timeout), so the empty answer is not cached
  // and the next caller — the page or the next sweep — tries again.
  let answered = false;

  // Day list first: one request serves every fixture of that date, so the
  // match page and the warm sweep no longer cost a search per team.
  let event: SharpApiEvent | undefined;
  for (const offset of [-1, 0, 1]) {
    const dayKey = new Date(kickoffMs + offset * 86_400_000).toISOString().slice(0, 10);
    const dayEvents = await sharpEventsForDay(dayKey, apiSport, priority);
    if (dayEvents === null) continue;
    answered = true;
    event = pickSharpEvent(dayEvents, homeTeam, awayTeam, kickoffMs);
    if (event) break;
  }

  // Fallback: the day list can miss a fixture when the sport tier or day list
  // is truncated. Two searches at most, each on the team name without a club
  // prefix.
  if (!event?.id) {
    for (const team of [homeTeam, awayTeam]) {
      for (const query of teamQueryVariants(team).slice(0, 2)) {
        const candidates = await searchSharpEvents(query, apiSport, priority);
        if (candidates === null) continue;
        answered = true;
        event = pickSharpEvent(candidates, homeTeam, awayTeam, kickoffMs);
        if (event) break;
      }
      if (event) break;
    }
  }

  if (!event?.id) {
    if (!answered) {
      console.info(`[SharpAPI] No answer for "${homeTeam}" vs "${awayTeam}" — retry later`);
      return [];
    }
    console.info(
      `[SharpAPI] No event for "${homeTeam}" vs "${awayTeam}" — page keeps the core markets only`,
    );
    setCached(cacheKey, [], 5 * 60 * 1000);
    return [];
  }

  // An event the provider lists with only the core markets has no deep book
  // to fetch. Skip the odds request and keep the budget for fixtures that do.
  if (typeof event.market_count === 'number' && event.market_count <= 3) {
    console.info(
      `[SharpAPI] Event "${event.id}" lists ${event.market_count} markets only — skipping the odds request`,
    );
    setCached(cacheKey, [], 10 * 60 * 1000);
    return [];
  }

  const response = await sharpFetch<SharpApiCollection<SharpApiOddsRow>>(
    `events/${encodeURIComponent(event.id)}/odds`,
    {},
    priority,
  );
  if (response === null) {
    console.info(`[SharpAPI] No odds answer for event "${event.id}" — retry later`);
    return [];
  }
  const rows = Array.isArray(response.data) ? response.data : [];
  const matchingRows = rows.filter(row =>
    row.home_team && row.away_team &&
    (!row.event_id || row.event_id === event!.id) &&
    teamMatch(row.home_team, homeTeam) &&
    teamMatch(row.away_team, awayTeam),
  );
  if (!matchingRows.length) {
    console.info(
      `[SharpAPI] Event "${event.id}" returned ${rows.length} rows, none for "${homeTeam}" vs "${awayTeam}"`,
    );
  }
  setCached(cacheKey, matchingRows, matchingRows.length ? CACHE_TTL_MS : 5 * 60 * 1000);
  return matchingRows;
}

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Fetch every bookmaker-backed market SharpAPI exposes for one event.
 * SharpAPI's current event-odds endpoint returns flat selection rows; do not
 * substitute or derive prices when the provider has no rows for the event.
 */
export async function getSharpApiRealMarkets(
  homeTeam: string,
  awayTeam: string,
  kickoffIso: string,
  sportSlug = 'soccer',
  priority: SharpPriority = 'interactive',
): Promise<Market[]> {
  const rows = await fetchSharpApiEventRowsForMatch(homeTeam, awayTeam, kickoffIso, sportSlug, priority);
  return sharpRowsToMarkets(rows, homeTeam, awayTeam, sportSlug);
}

/**
 * Fetch current main-market odds from SharpAPI and return
 * an index keyed by `${homeNorm}_${awayNorm}_${dateKey}` — the same format
 * used by `buildRealOddsIndex` in unified-sports-api.ts.
 */
export async function buildSharpApiOddsIndex(): Promise<Map<string, { odds: MatchOdds; markets: Market[] }>> {
  const apiKey = await getApiKey('sharp_api_key');
  if (!apiKey) return new Map();

  const cacheKey = 'sharpapi-odds-index';
  const cached = getCached<Map<string, { odds: MatchOdds; markets: Market[] }>>(cacheKey);
  if (cached) return cached;

  const index = new Map<string, { odds: MatchOdds; markets: Market[] }>();
  const res = await sharpFetch<SharpApiCollection<SharpApiOddsRow>>('odds', {
    market: 'main,spread,total',
    limit: '200',
  });

  const byEvent = new Map<string, SharpApiOddsRow[]>();
  for (const row of res?.data || []) {
    if (!row.event_id || !row.home_team || !row.away_team || !row.event_start_time) continue;
    const rows = byEvent.get(row.event_id) || [];
    rows.push(row);
    byEvent.set(row.event_id, rows);
  }

  for (const rows of byEvent.values()) {
    const first = rows[0];
    const markets = sharpRowsToMarkets(rows, first.home_team, first.away_team, first.sport || 'soccer');
    const h2h = markets.find(market => market.key === 'h2h');
    if (!h2h) continue;
    const home = h2h.outcomes.find(outcome => normalizeTeam(outcome.name) === normalizeTeam(first.home_team));
    const away = h2h.outcomes.find(outcome => normalizeTeam(outcome.name) === normalizeTeam(first.away_team));
    const draw = h2h.outcomes.find(outcome => outcome.name.toLowerCase() === 'draw');
    if (!home || !away) continue;

    const eventStartMs = new Date(first.event_start_time!).getTime();
    if (!Number.isFinite(eventStartMs)) continue;
    const dateKey = new Date(eventStartMs).toISOString().slice(0, 10);
    const entry = {
      odds: {
        home: home.price,
        away: away.price,
        ...(draw ? { draw: draw.price } : {}),
        bookmaker: 'SharpAPI best available',
        lastUpdate: new Date(),
      },
      markets,
    };
    const homeKey = normalizeTeam(first.home_team);
    const awayKey = normalizeTeam(first.away_team);
    index.set(`${homeKey}_${awayKey}_${dateKey}`, entry);
    index.set(`${awayKey}_${homeKey}_${dateKey}`, entry);
  }

  if (index.size > 0) {
    setCached(cacheKey, index);
    console.log(`[SharpAPI] Loaded odds for ${index.size / 2} matches`);
  }

  return index;
}

/**
 * Fetch outrights (futures/winner markets) from SharpAPI for a given sport key.
 * Returns an array of outright entries compatible with the Outright type.
 */
export interface SharpOutright {
  team: string;
  price: number;
  bookmaker: string;
}

export async function getSharpApiOutrights(sportKey: string): Promise<SharpOutright[]> {
  const apiKey = await getApiKey('sharp_api_key');
  if (!apiKey) return [];

  const cacheKey = `sharpapi-outrights-${sportKey}`;
  const cached = getCached<SharpOutright[]>(cacheKey);
  if (cached) return cached;

  const res = await sharpFetch<SharpApiCollection<SharpApiOddsRow>>('odds', {
    sport: sharpSportSlug(sportKey) || sportKey,
    include_futures: 'true',
    limit: '200',
  });

  const outrights: SharpOutright[] = [];
  for (const row of res?.data || []) {
    if (!/future|outright|championship|tournament_winner|season_winner/i.test(row.market_type)) continue;
    const price = decimalOdds(row);
    const team = row.selection?.trim();
    if (!team || !price) continue;
    outrights.push({
      team,
      price,
      bookmaker: prettyBmName(row.sportsbook || 'SharpAPI'),
    });
  }

  // Dedupe: keep best price per team
  const best = new Map<string, SharpOutright>();
  for (const o of outrights) {
    const existing = best.get(o.team);
    if (!existing || o.price > existing.price) best.set(o.team, o);
  }

  const result = Array.from(best.values()).sort((a, b) => a.price - b.price);
  if (result.length > 0) setCached(cacheKey, result);
  return result;
}

// ── Per-match bookmaker lines ─────────────────────────────────────────────────

/**
 * Feeds do not agree on club prefixes and short forms. ESPN says "VfB
 * Stuttgart" while SharpAPI may say "Stuttgart"; "1. FC Koln" against "Koln".
 * Exact equality dropped those fixtures, so their page fell back to the three
 * core ESPN markets. Accept the same name when one side contains the other,
 * but only when the shorter name is long enough to stay unambiguous.
 */
function teamMatch(a: string, b: string): boolean {
  const an = normalizeTeam(a);
  const bn = normalizeTeam(b);
  if (!an || !bn) return false;
  if (an === bn) return true;
  const [short, long] = an.length <= bn.length ? [an, bn] : [bn, an];
  return short.length >= 5 && long.includes(short);
}

/**
 * Search queries for one team name: the name as given, and the name without
 * club prefixes (VfB, VfL, TSG, SSC, 1. FC …) that some feeds leave out.
 */
function teamQueryVariants(name: string): string[] {
  const withoutPrefix = name
    .replace(/\b\d+\.?\s*/g, ' ')
    .replace(/\b(vfb|vfl|vfr|tsg|ssc|sc|fc|cf|afc|cfc|ac|as|ss|sv|spvgg|fsv|bsc|fk|sk|rc|club)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const longestWord = name.split(/\s+/).sort((x, y) => y.length - x.length)[0] || '';
  return Array.from(new Set([name, withoutPrefix, longestWord].filter(q => q.length >= 3)));
}

export interface SharpBookmakerLine {
  bookmaker: string;
  display: string;
  home: number;
  draw?: number;
  away: number;
}

/**
 * Return per-bookmaker h2h lines from SharpAPI for a specific match.
 * Used as a tertiary fallback in the bookmaker-odds endpoint when both
 * SportsGameOdds and ESPN-embedded odds are empty.
 *
 * Free tier provides DraftKings + FanDuel lines with ~60 s delay.
 */
export async function getSharpApiBookmakerLines(
  homeTeam: string,
  awayTeam: string,
  kickoffIso: string,
  hasDraw: boolean,
  sportSlug = 'soccer',
  priority: SharpPriority = 'interactive',
): Promise<SharpBookmakerLine[]> {
  const rows = await fetchSharpApiEventRowsForMatch(homeTeam, awayTeam, kickoffIso, sportSlug, priority);
  const books = new Map<string, { home?: number; draw?: number; away?: number }>();

  for (const row of rows) {
    if (sharpMarketKey(row, sportSlug) !== 'h2h') continue;
    const price = decimalOdds(row);
    if (!price) continue;

    const book = row.sportsbook?.trim();
    if (!book) continue;
    const selectionType = (row.selection_type || '').toLowerCase();
    const selection = row.selection?.trim() || '';
    const line = books.get(book) || {};
    if (['home', 'home_team', 'team_1', 'participant_1'].includes(selectionType) ||
        ['home', 'home_team', '1'].includes(selection.toLowerCase()) ||
        teamMatch(selection, homeTeam)) {
      if (!line.home || price > line.home) line.home = price;
    }
    else if (['away', 'away_team', 'team_2', 'participant_2'].includes(selectionType) ||
        ['away', 'away_team', '2'].includes(selection.toLowerCase()) ||
        teamMatch(selection, awayTeam)) {
      if (!line.away || price > line.away) line.away = price;
    }
    else if (['draw', 'tie'].includes(selectionType) || ['draw', 'tie', 'x'].includes(selection.toLowerCase())) {
      if (!line.draw || price > line.draw) line.draw = price;
    }
    books.set(book, line);
  }

  return Array.from(books.entries())
    .filter(([, line]) => line.home && line.away)
    .map(([book, line]) => ({
      bookmaker: book.toLowerCase().replace(/[^a-z0-9]/g, ''),
      display: prettyBmName(book),
      home: line.home!,
      away: line.away!,
      ...(hasDraw && line.draw ? { draw: line.draw } : {}),
    }));
}

function prettyBmName(key: string): string {
  const map: Record<string, string> = {
    draftkings: 'DraftKings',
    fanduel: 'FanDuel',
    betmgm: 'BetMGM',
    espnbet: 'ESPN BET',
    caesars: 'Caesars',
  };
  return map[key.toLowerCase()] || key.replace(/[_-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Test the API key and return basic status information.
 */
export async function testSharpApiKey(): Promise<{ ok: boolean; message: string; detail?: string }> {
  const apiKey = await getApiKey('sharp_api_key');
  if (!apiKey) return { ok: false, message: 'API key not configured' };

  try {
    const res = await fetch(`${BASE}/odds?limit=1`, {
      headers: { 'X-API-Key': apiKey },
      signal: AbortSignal.timeout(8_000),
      cache: 'no-store',
    });

    if (res.status === 401) return { ok: false, message: 'Invalid API key' };
    if (res.status === 403) return { ok: false, message: 'API plan does not allow this endpoint' };
    if (res.status === 429) return { ok: false, message: 'Rate limit exceeded' };
    if (!res.ok) return { ok: false, message: `API error: HTTP ${res.status}` };

    const data = await res.json() as SharpApiCollection<SharpApiOddsRow>;
    _backoffUntil = 0;
    return {
      ok: true,
      message: 'Key valid, API responding',
      detail: `${Array.isArray(data?.data) ? data.data.length : 0} odds rows returned`,
    };
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError'
      ? 'SharpAPI request timed out'
      : 'Could not reach SharpAPI';
    return { ok: false, message };
  }
}
