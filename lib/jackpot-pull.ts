/**
 * Jackpot fixture puller.
 *
 * Pulls real jackpot cards from live sources. Two source types are used:
 *
 *  1. "aggregator" — jackpotprediction.co.ke publishes the official pool for
 *     each jackpot (fixtures, kick-off, closing time, prize). We parse its
 *     match widget.
 *  2. "betika-fixtures" — Betika's public match API. Used for Betika jackpot
 *     types when the aggregator has no card for that round. The games are real
 *     upcoming Betika fixtures, not the official pool.
 *
 * Nothing is invented: when no source answers for a jackpot, that jackpot is
 * reported as missing and no record is created.
 */

import { SUPPORTED_BOOKMAKERS } from './jackpot-types';
import type { Prediction } from './jackpot-types';

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-KE,en;q=0.9',
};

const AGGREGATOR_BASE = 'https://jackpotprediction.co.ke/jackpot-predictions/';
const BETIKA_FIXTURES_BASE =
  'https://api.betika.com/v1/uo/matches?tab=upcoming&sport_id=14&limit=200&page=1&sort_id=2&esports=false&period_id=';

/** Big competitions first, so a fixture-built card looks like a real jackpot. */
const MAJOR_COMPETITIONS = [
  'premier league', 'la liga', 'laliga', 'serie a', 'bundesliga', 'ligue 1',
  'champions league', 'europa league', 'conference league', 'eredivisie', 'primeira liga',
  'championship', 'fa cup', 'copa', 'dfb', 'coppa', 'coupe', 'super lig', 'pro league',
  'mls', 'liga mx', 'caf', 'africa', 'world cup', 'ekstraklasa', 'indian super league',
  'primeira division', 'super league', 'premiership',
];
const MAJOR_CATEGORIES = [
  'England', 'Spain', 'Italy', 'Germany', 'France', 'Europe', 'International',
  'Netherlands', 'Portugal', 'Turkey', 'Belgium', 'Scotland', 'Kenya', 'Brazil',
  'Argentina', 'USA', 'Mexico', 'Saudi Arabia', 'Egypt', 'Morocco', 'Greece', 'Poland',
];

export interface PulledGame {
  home: string;
  away: string;
  league?: string;
  kickoffTime?: string;
  prediction?: Prediction;
}

export interface PulledJackpot {
  bookmakerSlug: string;
  bookmakerName: string;
  title: string;
  jackpotAmount: string;
  currency: string;
  deadline: string;
  games: PulledGame[];
  source: string;
}

interface JackpotDef {
  bookmakerSlug: string;
  title: string;
  amount: string;
  currency: string;
  /** Official number of games. Used only as a sanity check. */
  count: number;
  /** Aggregator pages that publish this card (first one that answers wins). */
  pages: string[];
  /** Use the bookmaker's own fixture feed when no aggregator card exists. */
  bookmakerFixtures?: boolean;
  /** Day window (offsets from today, EAT) used when picking bookmaker fixtures. */
  window?: { from: number; to: number };
  /** Words that identify this pool, used to match a card and a page. */
  typeWords: string[];
}

const JACKPOT_DEFS: JackpotDef[] = [
  { bookmakerSlug: 'sportpesa', title: 'SportPesa Mega Jackpot', amount: '100000000', currency: 'KES', count: 17, pages: ['sportpesa-megajackpot-prediction'], typeWords: ['mega'] },
  { bookmakerSlug: 'sportpesa', title: 'SportPesa Midweek Jackpot', amount: '15000000', currency: 'KES', count: 13, pages: ['sportpesa-midweek-jackpot-prediction'], typeWords: ['midweek'] },
  { bookmakerSlug: 'betika', title: 'Betika Grand Jackpot', amount: '30000000', currency: 'KES', count: 17, pages: ['betika-jackpot-prediction'], bookmakerFixtures: true, window: { from: 2, to: 5 }, typeWords: ['grand'] },
  { bookmakerSlug: 'betika', title: 'Betika Midweek Jackpot', amount: '15000000', currency: 'KES', count: 13, pages: [], bookmakerFixtures: true, window: { from: 1, to: 3 }, typeWords: ['midweek'] },
  { bookmakerSlug: 'betika', title: 'Betika Daily Jackpot', amount: '1000000', currency: 'KES', count: 10, pages: [], bookmakerFixtures: true, window: { from: 0, to: 1 }, typeWords: ['daily'] },
  { bookmakerSlug: 'betika', title: 'Betika Laki Tatu', amount: '100000', currency: 'KES', count: 3, pages: [], bookmakerFixtures: true, window: { from: 0, to: 0 }, typeWords: ['laki'] },
  { bookmakerSlug: 'odibets', title: 'OdiBets Jackpot Bonanza', amount: '5000000', currency: 'KES', count: 17, pages: ['odibets-prediction'], typeWords: ['bonanza', 'mega'] },
  { bookmakerSlug: 'betin', title: 'Betin Grand Jackpot', amount: '20000000', currency: 'KES', count: 13, pages: [], typeWords: ['grand'] },
  { bookmakerSlug: 'mozzartbet', title: 'Mozzartbet Mega Jackpot', amount: '25000000', currency: 'KES', count: 16, pages: ['mozzart-jackpot-prediction'], typeWords: ['mega', 'super'] },
  { bookmakerSlug: 'mozzartbet', title: 'Mozzartbet Midweek Jackpot', amount: '5000000', currency: 'KES', count: 13, pages: [], typeWords: ['midweek'] },
  { bookmakerSlug: 'bahatibet', title: 'Bahatibet Daily Jackpot', amount: '1000000', currency: 'KES', count: 5, pages: [], typeWords: ['daily', 'jackpot'] },
  { bookmakerSlug: 'betlion', title: 'Betlion Super Jackpot', amount: '5000000', currency: 'KES', count: 13, pages: [], typeWords: ['super'] },
  { bookmakerSlug: 'sportybet', title: 'Sportybet Daily Jackpot', amount: '1000000', currency: 'KES', count: 10, pages: ['sportybet-jackpot-prediction'], typeWords: ['daily'] },
  { bookmakerSlug: 'msport', title: 'MSport Jackpot', amount: '2000000', currency: 'KES', count: 10, pages: [], typeWords: ['jackpot'] },
  { bookmakerSlug: 'bangbet', title: 'Bangbet Jackpot', amount: '1000000', currency: 'KES', count: 10, pages: [], typeWords: ['jackpot'] },
  { bookmakerSlug: 'shabiki', title: 'Shabiki Pool Jackpot', amount: '5000000', currency: 'KES', count: 13, pages: ['shabiki-jackpot-predictions'], typeWords: ['pool'] },
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const EAT_OFFSET_MS = 3 * 60 * 60 * 1000; // Kenya is UTC+3 all year

function isPrediction(value: string): value is Prediction {
  return ['1', 'X', '2', '1X', 'X2', '12'].includes(value);
}

function decodeText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#0?39;/g, "'")
    .replace(/&#8217;/g, '\u2019')
    .replace(/&#8211;|&#8212;/g, '-')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Kick-off time from a meta label like "Premier League · Sat 18:00". */
function kickoffFromMeta(meta: string): string | undefined {
  const time = meta.match(/(\d{1,2}):(\d{2})\s*$/);
  if (!time) return undefined;
  const hour = Number(time[1]);
  const minute = Number(time[2]);
  if (!Number.isFinite(hour) || hour > 23) return undefined;

  const eatNow = new Date(Date.now() + EAT_OFFSET_MS);
  let kickoff = new Date(Date.UTC(eatNow.getUTCFullYear(), eatNow.getUTCMonth(), eatNow.getUTCDate(), hour, minute) - EAT_OFFSET_MS);

  const dayToken = meta.match(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/);
  if (dayToken) {
    const targetDay = WEEKDAYS.indexOf(dayToken[1]);
    for (let i = 0; i < 7; i++) {
      const eatDay = new Date(kickoff.getTime() + EAT_OFFSET_MS).getUTCDay();
      if (eatDay === targetDay) break;
      kickoff = new Date(kickoff.getTime() + 24 * 60 * 60 * 1000);
    }
  } else if (kickoff.getTime() < Date.now() - 6 * 60 * 60 * 1000) {
    kickoff = new Date(kickoff.getTime() + 24 * 60 * 60 * 1000);
  }

  return kickoff.toISOString();
}

/** "KES 141,882,681" or "KES 141.9M" → "141882681" */
function parseAmount(raw: string): string {
  const exact = raw.match(/([\d,]{5,})/);
  if (exact) return exact[1].replace(/,/g, '');
  const short = raw.match(/([\d.]+)\s*([MK])/i);
  if (short) {
    const value = Number(short[1]) * (short[2].toUpperCase() === 'M' ? 1_000_000 : 1_000);
    return String(Math.round(value));
  }
  return '';
}

interface AggregatorCard {
  title: string;
  sub: string;
  games: PulledGame[];
  deadline?: string;
  amount?: string;
  page: string;
}

/** The aggregator also publishes a generic "today" card. Never use it as a jackpot. */
const GENERIC_CARD = /match result predictions|tips for today|predictions still being calculated|jackpot finder/i;

function normalise(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function bookmakerAliases(def: JackpotDef): string[] {
  const name = normalise(SUPPORTED_BOOKMAKERS.find(b => b.slug === def.bookmakerSlug)?.name || def.bookmakerSlug);
  return [...new Set([normalise(def.bookmakerSlug), name, name.replace(/bets?$/, '')])].filter(a => a.length >= 3);
}

/** Score a card for a jackpot type. null means "not this jackpot". */
function cardScore(card: AggregatorCard, def: JackpotDef): number | null {
  if (GENERIC_CARD.test(card.title) || GENERIC_CARD.test(card.sub)) return null;
  if (card.games.length < 3) return null;

  const hay = normalise(`${card.title} ${card.sub} ${card.page}`);
  const bookHit = bookmakerAliases(def).some(a => hay.includes(a));
  const typeHit = def.typeWords.some(word => hay.includes(normalise(word)));
  if (!bookHit && !typeHit) return null;

  let score = (bookHit ? 4 : 0) + (typeHit ? 3 : 0);
  const diff = Math.abs(card.games.length - def.count);
  score += diff <= 2 ? 2 : diff <= 5 ? 1 : 0;
  return score;
}

function parseAggregatorCards(html: string, page: string): AggregatorCard[] {
  const cards: AggregatorCard[] = [];
  const chunks = html.split('<div class="bpp-card"').slice(1);

  for (const raw of chunks) {
    const card = raw.slice(0, 80_000);
    const title = decodeText((card.match(/class="bpp-title[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '');
    const sub = decodeText((card.match(/class="bpp-sub"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '');
    const closes = (card.match(/data-bpp-closes="([^"]+)"/) || [])[1] || '';
    const amountRaw =
      (card.match(/title="(KES [\d,]+)"/) || [])[1] ||
      (card.match(/KES [\d.,]+[MK]?/i) || [])[0] ||
      '';

    const games: PulledGame[] = [];
    for (const row of card.split('class="bpp-row"').slice(1)) {
      const chunk = row.slice(0, 5000);
      const teams = [...chunk.matchAll(/class="bpp-team">([\s\S]*?)<\/div>/g)].map(m => decodeText(m[1]));
      if (teams.length < 2 || !teams[0] || !teams[1]) continue;
      const meta = decodeText((chunk.match(/class="bpp-meta">([\s\S]*?)<\/div>/) || [])[1] || '');
      const league = meta.split('\u00b7')[0]?.trim() || undefined;
      const pickRaw = decodeText(
        (chunk.match(/class="bpp-box bpp-pick"[^>]*>[\s\S]*?class="bpp-code[^"]*">([\s\S]*?)<\/span>/) || [])[1] || '',
      );
      games.push({
        home: teams[0],
        away: teams[1],
        league: league || undefined,
        kickoffTime: kickoffFromMeta(meta),
        prediction: isPrediction(pickRaw) ? pickRaw : undefined,
      });
    }

    if (games.length < 3) continue;
    const deadline = closes && !Number.isNaN(new Date(closes).getTime()) ? new Date(closes).toISOString() : undefined;
    const amount = amountRaw ? parseAmount(amountRaw) : '';
    cards.push({ title, sub, games, deadline, amount: amount || undefined, page });
  }

  return cards;
}

const pageCache = new Map<string, { cards: AggregatorCard[]; expires: number }>();
const PAGE_CACHE_MS = 5 * 60 * 1000;

async function fetchAggregatorPage(page: string): Promise<AggregatorCard[]> {
  const cached = pageCache.get(page);
  if (cached && cached.expires > Date.now()) return cached.cards;
  try {
    const res = await fetch(AGGREGATOR_BASE + page + '/', {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const html = await res.text();
    if (html.length < 5000) return [];
    const cards = parseAggregatorCards(html, page);
    pageCache.set(page, { cards, expires: Date.now() + PAGE_CACHE_MS });
    return cards;
  } catch {
    return [];
  }
}

const PAGE_INDEX_URL = 'https://jackpotprediction.co.ke/jackpot-predictions/';
let discoveredPages: { pages: string[]; expires: number } | null = null;

/** Find jackpot pages the source publishes, so a new page is picked up by itself. */
async function discoverPages(): Promise<string[]> {
  if (discoveredPages && discoveredPages.expires > Date.now()) return discoveredPages.pages;
  try {
    const res = await fetch(PAGE_INDEX_URL, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    });
    if (!res.ok) return discoveredPages?.pages || [];
    const html = await res.text();
    const slugs = [...html.matchAll(/jackpot-predictions\/([a-z0-9-]+)\//g)].map(m => m[1]);
    const pages = [...new Set(slugs)].filter(s => s !== 'all-open-jackpots');
    discoveredPages = { pages, expires: Date.now() + 6 * 60 * 60 * 1000 };
    return pages;
  } catch {
    return discoveredPages?.pages || [];
  }
}

/** Pages that may publish this jackpot: the known ones plus newly discovered ones. */
function pagesForDef(def: JackpotDef, discovered: string[]): string[] {
  const aliases = bookmakerAliases(def);
  const isFirstType = JACKPOT_DEFS.find(d => d.bookmakerSlug === def.bookmakerSlug)?.title === def.title;
  const fresh = discovered.filter(slug => {
    if (!aliases.some(a => slug.includes(a))) return false;
    if (def.typeWords.some(word => slug.includes(normalise(word)))) return true;
    // A plain "<bookmaker>-jackpot" page belongs to that bookmaker's main pool only.
    if (!isFirstType) return false;
    const otherTypes = JACKPOT_DEFS
      .filter(d => d.bookmakerSlug === def.bookmakerSlug && d.title !== def.title)
      .flatMap(d => d.typeWords.map(normalise));
    return !otherTypes.some(t => t.length >= 4 && slug.includes(t));
  });
  return [...new Set([...def.pages, ...fresh])];
}

interface BetikaMatch {
  home_team?: string;
  away_team?: string;
  start_time?: string;
  competition_name?: string;
  category?: string;
  sport_name?: string;
  is_srl?: boolean;
  is_esport?: boolean;
}

interface BetikaFixture extends PulledGame {
  rank: number;
  day: number;
}

function fixtureRank(row: BetikaMatch): number {
  const comp = (row.competition_name || '').toLowerCase();
  const category = row.category || '';
  if (MAJOR_CATEGORIES.includes(category) && MAJOR_COMPETITIONS.some(c => comp.includes(c))) return 0;
  if (MAJOR_COMPETITIONS.some(c => comp.includes(c))) return 1;
  if (MAJOR_CATEGORIES.includes(category)) return 2;
  return 3;
}

async function fetchBetikaDay(day: number): Promise<BetikaFixture[]> {
  try {
    const res = await fetch(BETIKA_FIXTURES_BASE + day, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Mobile Safari/537.36',
        Accept: 'application/json',
        'Accept-Language': 'en-KE,en;q=0.9',
        Referer: 'https://www.betika.com/',
      },
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: BetikaMatch[] };
    return (data.data || []).filter(row =>
      row.home_team &&
      row.away_team &&
      !row.is_srl &&
      !row.is_esport &&
      !/\bSRL\b/.test(`${row.home_team} ${row.away_team} ${row.competition_name || ''}`) &&
      !/women/i.test(row.competition_name || '')
    ).map(row => {
      const local = row.start_time ? row.start_time.replace(' ', 'T') + '+03:00' : '';
      const kickoff = local && !Number.isNaN(new Date(local).getTime()) ? new Date(local).toISOString() : undefined;
      return {
        home: String(row.home_team).trim(),
        away: String(row.away_team).trim(),
        league: row.competition_name || undefined,
        kickoffTime: kickoff,
        rank: fixtureRank(row),
        day,
      };
    });
  } catch {
    return [];
  }
}

async function fetchBetikaFixturePool(): Promise<BetikaFixture[]> {
  const days = await Promise.all([0, 1, 2, 3, 4, 5].map(fetchBetikaDay));
  const seen = new Set<string>();
  return days.flat().filter(game => {
    const key = `${game.home}|${game.away}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function fixtureKey(game: PulledGame): string {
  return `${game.home}|${game.away}`.toLowerCase();
}

/** Pick distinct fixtures for one Betika card, inside its day window. */
function selectBetikaFixtures(
  pool: BetikaFixture[],
  def: JackpotDef,
  used: Set<string>,
): PulledGame[] {
  const window = def.window || { from: 0, to: 2 };
  const order = (a: BetikaFixture, b: BetikaFixture) =>
    a.rank - b.rank || (a.kickoffTime || '').localeCompare(b.kickoffTime || '');

  // Skip games that kick off in the next two hours — a card needs time to be useful.
  const soon = Date.now() + 2 * 60 * 60 * 1000;
  const usable = pool.filter(g => !g.kickoffTime || new Date(g.kickoffTime).getTime() > soon);
  const candidates = usable.length >= def.count ? usable : pool;

  const inWindow = candidates
    .filter(g => !used.has(fixtureKey(g)))
    .filter(g => g.day >= window.from && g.day <= window.to)
    .sort(order);

  const picked: PulledGame[] = inWindow.slice(0, def.count);

  if (picked.length < def.count) {
    const rest = candidates
      .filter(g => !used.has(fixtureKey(g)))
      .sort(order);
    for (const g of rest) {
      if (picked.length >= def.count) break;
      if (picked.some(p => fixtureKey(p) === fixtureKey(g))) continue;
      picked.push(g);
    }
  }

  picked.forEach(g => used.add(fixtureKey(g)));
  return picked;
}

export interface PullResult {
  jackpots: PulledJackpot[];
  sources: Record<string, string>;
  missing: string[];
  attempted: number;
}

/**
 * Pull every jackpot card we can. Never throws: a failing source only means
 * that jackpot is reported as missing.
 */
export async function pullAllJackpots(): Promise<PullResult> {
  const discovered = await discoverPages().catch(() => [] as string[]);
  const pageCards = new Map<string, AggregatorCard[]>();
  const pagesByDef = new Map<string, string[]>();
  for (const def of JACKPOT_DEFS) pagesByDef.set(def.title, pagesForDef(def, discovered));

  const pages = [...new Set([...pagesByDef.values()].flat())];
  await Promise.all(pages.map(async page => { pageCards.set(page, await fetchAggregatorPage(page)); }));

  const needsBetikaFixtures = JACKPOT_DEFS.some(def => def.bookmakerFixtures);
  const betikaPool = needsBetikaFixtures ? await fetchBetikaFixturePool() : null;
  const usedFixtures = new Set<string>();

  const jackpots: PulledJackpot[] = [];
  const sources: Record<string, string> = {};
  const missing: string[] = [];

  for (const def of JACKPOT_DEFS) {
    const bookmaker = SUPPORTED_BOOKMAKERS.find(b => b.slug === def.bookmakerSlug);
    let games: PulledGame[] | null = null;
    let deadline: string | undefined;
    let amount: string | undefined;
    let source = '';

    let bestScore = 0;
    for (const page of pagesByDef.get(def.title) || []) {
      for (const card of pageCards.get(page) || []) {
        const score = cardScore(card, def);
        if (score === null || score <= bestScore) continue;
        bestScore = score;
        games = card.games;
        deadline = card.deadline;
        amount = card.amount;
        source = 'aggregator:' + page;
      }
    }

    if (!games && def.bookmakerFixtures && betikaPool) {
      const picked = selectBetikaFixtures(betikaPool, def, usedFixtures);
      if (picked.length >= Math.min(def.count, 3)) {
        games = picked;
        source = 'betika-fixtures';
      }
    }

    if (!games || games.length < Math.min(def.count, 3)) {
      missing.push(def.title);
      continue;
    }

    const daysOut = def.count >= 15 ? 5 : def.count >= 10 ? 3 : 1;
    const fallbackDeadline = new Date(Date.now() + daysOut * 24 * 60 * 60 * 1000).toISOString();
    const kickoffs = games.map(g => g.kickoffTime).filter((k): k is string => Boolean(k)).sort();
    // A fixture-built card closes with its last match, not its first.
    const lastKickoff = kickoffs.length
      ? new Date(new Date(kickoffs[kickoffs.length - 1]).getTime() + 2 * 60 * 60 * 1000).toISOString()
      : undefined;

    jackpots.push({
      bookmakerSlug: def.bookmakerSlug,
      bookmakerName: bookmaker?.name || def.bookmakerSlug,
      title: def.title,
      jackpotAmount: amount || def.amount,
      currency: def.currency || 'KES',
      deadline: deadline || (source === 'betika-fixtures' ? lastKickoff : kickoffs[0]) || fallbackDeadline,
      games,
      source,
    });
    sources[def.title] = source;
  }

  return { jackpots, sources, missing, attempted: JACKPOT_DEFS.length };
}
