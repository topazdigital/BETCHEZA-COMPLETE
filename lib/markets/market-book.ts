import {
  fetchAllMarketsForEvent,
  getOddsIndexMarketsForMatch,
  resolveOddsApiEventEntry,
  type Market,
} from '@/lib/api/unified-sports-api';

/**
 * Server-side "market book" for one fixture.
 *
 * Why this exists: the match page used to build the full market set only
 * inside a details request, and only while a browser stayed on the page and
 * polled. The first response often went out with the three core ESPN markets,
 * the full book finished after that response, and so the extra markets appeared
 * only after the visitor had waited on the page. Nothing built the book when
 * nobody was looking, so a fresh visit always started at three markets again.
 *
 * This module keeps one book per fixture in memory, builds it at most once at a
 * time, and lets the cron warm it before any visitor arrives. The details page,
 * the AI prediction and the daily strategy all read the same book.
 */

export type MarketBookInput = {
  matchId?: string;
  homeTeam: string;
  awayTeam: string;
  kickoffTime: string | Date;
  /** App sport slug, for example 'football' or 'basketball'. */
  sportSlug?: string;
  /** Draw markets exist for all sports except the two-way ones. */
  hasDraw?: boolean;
  espnLeague?: string;
  /**
   * 'background' lets the warm sweep give its provider slot back to a visitor.
   * Page requests use the default 'interactive'.
   */
  priority?: 'interactive' | 'background';
};

const BOOK_TTL_MS = 10 * 60_000;
const BOOK_MISS_TTL_MS = 90_000;

type BookEntry = { markets: Market[]; ts: number; miss: boolean };

const g = globalThis as {
  __marketBook?: Map<string, BookEntry>;
  __marketBookInFlight?: Map<string, Promise<Market[]>>;
};
if (!g.__marketBook) g.__marketBook = new Map();
if (!g.__marketBookInFlight) g.__marketBookInFlight = new Map();

function normTeam(value: string): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Stable key across ID formats: the same fixture resolves to one book. */
export function marketBookKey(input: MarketBookInput): string {
  const ms = new Date(input.kickoffTime).getTime();
  const day = Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : 'unknown';
  return `${normTeam(input.homeTeam)}_${normTeam(input.awayTeam)}_${day}`;
}

async function withTimeout<T>(promise: Promise<T>, fallback: T, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>(resolve => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Collapse duplicate projections from every provider while keeping the highest
 * real price for the same selection. Derived (model-made) prices are dropped.
 */
export function mergeMarketBook(sources: Array<Market[] | undefined>): Market[] {
  const merged = new Map<string, Market>();

  for (const markets of sources) {
    for (const market of markets || []) {
      if (!market?.key || !market.outcomes?.length || market.isDerived) continue;

      const existing = merged.get(market.key);
      if (!existing) {
        merged.set(market.key, {
          ...market,
          outcomes: market.outcomes.map(outcome => ({ ...outcome })),
        });
        continue;
      }

      const outcomes = new Map(
        existing.outcomes.map(outcome => [
          `${outcome.name.trim().toLowerCase()}|${outcome.point ?? ''}`,
          outcome,
        ]),
      );
      for (const outcome of market.outcomes) {
        const outcomeKey = `${outcome.name.trim().toLowerCase()}|${outcome.point ?? ''}`;
        const previous = outcomes.get(outcomeKey);
        if (!previous || outcome.price > previous.price) {
          outcomes.set(outcomeKey, { ...outcome });
        }
      }
      existing.outcomes = Array.from(outcomes.values());
    }
  }

  return Array.from(merged.values()).filter(market => market.outcomes.length > 0);
}

function sofaScoreEventId(matchId?: string): number | null {
  if (!matchId || !matchId.startsWith('ss_')) return null;
  const parsed = parseInt(matchId.replace('ss_', ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

async function buildMarketBook(input: MarketBookInput): Promise<Market[]> {
  const hasDraw = input.hasDraw ?? true;
  const sportSlug = input.sportSlug || 'football';
  const sofaSport = sportSlug === 'soccer' ? 'football' : sportSlug;
  const kickoffMs = new Date(input.kickoffTime).getTime();
  const isoKickoff = new Date(Number.isFinite(kickoffMs) ? kickoffMs : Date.now()).toISOString();

  const [sofaMarkets, sgoMarkets, sharpMarkets] = await Promise.all([
    (async (): Promise<Market[]> => {
      try {
        const { findSofaScoreEventId } = await import('@/lib/api/sofascore');
        const { getSofaScoreMarkets } = await import('@/lib/api/sofascore-odds');
        const eventId = sofaScoreEventId(input.matchId)
          ?? await withTimeout(
            findSofaScoreEventId(input.homeTeam, input.awayTeam, kickoffMs, sofaSport),
            null,
            6_000,
          );
        if (!eventId) return [];
        const result = await withTimeout(getSofaScoreMarkets(eventId, hasDraw), null, 12_000);
        return (result?.markets ?? []) as Market[];
      } catch {
        return [];
      }
    })(),
    (async (): Promise<Market[]> => {
      try {
        const { getSgoRealMarkets } = await import('@/lib/api/sportsgameodds');
        const markets = await withTimeout(
          getSgoRealMarkets(input.homeTeam, input.awayTeam, isoKickoff),
          [],
          8_000,
        );
        return markets as unknown as Market[];
      } catch {
        return [];
      }
    })(),
    // SharpAPI carries the deepest book for football fixtures (halves, corner
    // and card lines, alternate totals). Without it a warmed book can be as
    // thin as the page it was meant to replace.
    (async (): Promise<Market[]> => {
      try {
        const { getSharpApiRealMarkets } = await import('@/lib/api/sharpapi');
        return await withTimeout(
          getSharpApiRealMarkets(
            input.homeTeam,
            input.awayTeam,
            isoKickoff,
            sportSlug,
            input.priority ?? 'interactive',
          ),
          [],
          // SharpAPI spaces its requests to stay inside the free plan limit, so
          // a build waits its turn. The book is warmed in the background, not
          // inside a page request, so a longer budget costs the visitor nothing.
          30_000,
        ) as Market[];
      } catch {
        return [];
      }
    })(),
  ]);

  let oddsApiMarkets: Market[] = [];
  try {
    const entry = await withTimeout(
      resolveOddsApiEventEntry(
        input.homeTeam,
        input.awayTeam,
        sportSlug === 'soccer' ? 'soccer' : sportSlug,
        input.espnLeague,
      ),
      null,
      6_000,
    );
    if (entry) {
      oddsApiMarkets = await withTimeout(
        fetchAllMarketsForEvent(entry.sportKey, entry.eventId),
        [],
        8_000,
      );
    }
  } catch {
    /* provider optional */
  }

  const indexMarkets = getOddsIndexMarketsForMatch(input.homeTeam, input.awayTeam);

  return mergeMarketBook([sofaMarkets, sgoMarkets, sharpMarkets, oddsApiMarkets, indexMarkets]);
}

// Keep memory bounded on a long-running server: drop the oldest entries.
const BOOK_CACHE_MAX = 200;
function pruneBookCache(): void {
  const cache = g.__marketBook!;
  if (cache.size <= BOOK_CACHE_MAX) return;
  const ordered = [...cache.entries()].sort((a, b) => a[1].ts - b[1].ts);
  for (const [key] of ordered.slice(0, cache.size - BOOK_CACHE_MAX)) {
    cache.delete(key);
  }
}

/** Fresh book, or null. Never makes a network request. */
export function getCachedMarketBook(input: MarketBookInput): Market[] | null {
  const hit = g.__marketBook!.get(marketBookKey(input));
  if (!hit || hit.miss) return null;
  if (Date.now() - hit.ts > BOOK_TTL_MS) return null;
  return hit.markets;
}

/** Replace the stored book with a richer set that a caller already built. */
export function rememberMarketBook(input: MarketBookInput, markets: Market[] | undefined): void {
  if (!markets?.length) return;
  const clean = mergeMarketBook([markets]);
  if (clean.length === 0) return;
  g.__marketBook!.set(marketBookKey(input), { markets: clean, ts: Date.now(), miss: false });
}

/**
 * Build the book now, or join the build that is already running.
 * Safe to call fire-and-forget: the result is kept for later requests.
 */
export function warmMarketBook(input: MarketBookInput): Promise<Market[]> {
  const key = marketBookKey(input);
  const hit = g.__marketBook!.get(key);
  if (hit && !hit.miss && Date.now() - hit.ts <= BOOK_TTL_MS) return Promise.resolve(hit.markets);
  // A background sweep waits out a recent empty result, so a fixture the
  // provider has no book for does not eat the shared request budget every few
  // minutes. A page request may try again at once.
  if (hit?.miss && input.priority === 'background' && Date.now() - hit.ts <= BOOK_MISS_TTL_MS) {
    return Promise.resolve(hit.markets);
  }

  const running = g.__marketBookInFlight!.get(key);
  if (running) return running;

  const run = buildMarketBook(input)
    .then(markets => {
      g.__marketBook!.set(key, {
        markets,
        ts: Date.now(),
        miss: markets.length === 0,
      });
      pruneBookCache();
      return markets;
    })
    .catch(() => {
      g.__marketBook!.set(key, {
        markets: [],
        ts: Date.now(),
        miss: true,
      });
      return [] as Market[];
    })
    .finally(() => {
      g.__marketBookInFlight!.delete(key);
    });

  g.__marketBookInFlight!.set(key, run);
  return run;
}

/**
 * Return the cached book, or wait a bounded time for a build.
 * A miss starts the build in the background, so the next read is complete.
 */
export async function ensureMarketBook(input: MarketBookInput, waitMs = 8_000): Promise<Market[]> {
  const cached = getCachedMarketBook(input);
  if (cached) return cached;
  const build = warmMarketBook(input);
  return withTimeout(build, getCachedMarketBook(input) ?? [], waitMs);
}

/** True when a complete book (more than the core markets) is already stored. */
export function hasRichMarketBook(input: MarketBookInput, min = 8): boolean {
  const book = getCachedMarketBook(input);
  return !!book && book.length >= min;
}
