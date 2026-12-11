/**
 * Real finished results for jackpot settlement.
 *
 * The main match cache already supplies finished scores when the sports
 * providers answer. These two extra sources keep settlement working when a
 * provider is blocked:
 *
 *  - OpenLigaDB: free, no key, German leagues.
 *  - TheSportsDB: free test key ("123"), daily fixtures with final scores.
 */

import { fetchOpenLigaDBMatches } from './api/openligadb';
import type { UnifiedMatch } from './api/unified-sports-api';

const TSDB_KEY = process.env.THESPORTSDB_KEY || '123';
const TSDB_BASE = `https://www.thesportsdb.com/api/v1/json/${TSDB_KEY}`;
const DAY_MS = 24 * 60 * 60 * 1000;

interface TsdbEvent {
  idEvent?: string;
  strEvent?: string;
  strLeague?: string;
  strSport?: string;
  strHomeTeam?: string;
  strAwayTeam?: string;
  intHomeScore?: string | null;
  intAwayScore?: string | null;
  strTimestamp?: string;
  dateEvent?: string;
  strTime?: string;
  strStatus?: string;
  strSeason?: string;
}

const FINISHED = /finished|ft|after|pen|aet|awarded/i;

function mapTsdbEvent(ev: TsdbEvent): UnifiedMatch | null {
  if (!ev.strHomeTeam || !ev.strAwayTeam) return null;
  const homeScore = ev.intHomeScore !== null && ev.intHomeScore !== undefined && ev.intHomeScore !== ''
    ? Number(ev.intHomeScore)
    : NaN;
  const awayScore = ev.intAwayScore !== null && ev.intAwayScore !== undefined && ev.intAwayScore !== ''
    ? Number(ev.intAwayScore)
    : NaN;
  if (!Number.isFinite(homeScore) || !Number.isFinite(awayScore)) return null;
  if (ev.strStatus && !FINISHED.test(ev.strStatus)) return null;

  const kickoffRaw = ev.strTimestamp || (ev.dateEvent ? `${ev.dateEvent}T${ev.strTime || '00:00:00'}Z` : '');
  const kickoff = kickoffRaw && !Number.isNaN(new Date(kickoffRaw).getTime()) ? new Date(kickoffRaw) : new Date();

  const leagueName = ev.strLeague || 'Football';
  return {
    id: `tsdb_${ev.idEvent || ev.strEvent || `${ev.strHomeTeam}-${ev.strAwayTeam}`}`,
    externalId: ev.idEvent,
    source: 'sportsdata-io',
    sportId: 1,
    sportKey: 'soccer',
    leagueId: 9500,
    leagueKey: `tsdb_${leagueName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    homeTeam: { id: `tsdb_${ev.strHomeTeam}`, name: ev.strHomeTeam, shortName: ev.strHomeTeam },
    awayTeam: { id: `tsdb_${ev.strAwayTeam}`, name: ev.strAwayTeam, shortName: ev.strAwayTeam },
    kickoffTime: kickoff,
    status: 'finished',
    homeScore,
    awayScore,
    league: {
      id: 9500,
      name: leagueName,
      slug: leagueName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      country: '',
      countryCode: '',
      tier: 1,
    },
    sport: { id: 1, name: 'Football', slug: 'soccer', icon: '⚽' },
    tipsCount: 0,
  };
}

async function fetchTsdbDay(dayOffset: number): Promise<UnifiedMatch[]> {
  const date = new Date(Date.now() - dayOffset * DAY_MS).toISOString().slice(0, 10);
  try {
    const res = await fetch(`${TSDB_BASE}/eventsday.php?d=${date}&s=Soccer`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12_000),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { events?: TsdbEvent[] | null };
    return (data.events || []).map(mapTsdbEvent).filter((m): m is UnifiedMatch => Boolean(m));
  } catch {
    return [];
  }
}

/**
 * Finished matches from the external free sources, for the last few days.
 * Returns [] on any failure so settlement can continue with the main cache.
 */
export async function fetchExternalFinishedMatches(daysBack = 7): Promise<UnifiedMatch[]> {
  const offsets = Array.from({ length: daysBack + 1 }, (_, i) => i);
  const [openLiga, ...tsdbDays] = await Promise.allSettled([
    fetchOpenLigaDBMatches(),
    ...offsets.map(day => fetchTsdbDay(day)),
  ]);

  const matches: UnifiedMatch[] = [];
  if (openLiga.status === 'fulfilled') matches.push(...openLiga.value);
  for (const day of tsdbDays) if (day.status === 'fulfilled') matches.push(...day.value);

  const seen = new Set<string>();
  return matches.filter(m => {
    const key = `${m.homeTeam.name}|${m.awayTeam.name}`.toLowerCase().replace(/[^a-z0-9|]/g, '');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
