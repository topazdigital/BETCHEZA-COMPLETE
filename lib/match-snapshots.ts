import { getAllMatches, type UnifiedMatch } from './api/unified-sports-api';
import type { MatchSnapshot } from './challenges-store';

/** Convert a live fixture into the small snapshot a challenge keeps. */
export function toMatchSnapshot(m: UnifiedMatch): MatchSnapshot {
  const rawOdds = (m as unknown as { odds?: Record<string, unknown> }).odds;
  let odds: MatchSnapshot['odds'] = null;
  if (rawOdds) {
    const h = Number(rawOdds.home ?? rawOdds['1'] ?? rawOdds.homeWin ?? 0);
    const d = Number(rawOdds.draw ?? rawOdds['X'] ?? rawOdds.drawOdds ?? 0);
    const a = Number(rawOdds.away ?? rawOdds['2'] ?? rawOdds.awayWin ?? 0);
    if (h > 1 && a > 1) odds = { home: h, draw: d > 1 ? d : 0, away: a };
  }

  return {
    id: m.id,
    homeTeam: m.homeTeam?.name || 'Home',
    awayTeam: m.awayTeam?.name || 'Away',
    homeLogo: m.homeTeam?.logo || null,
    awayLogo: m.awayTeam?.logo || null,
    league: m.league?.name || '',
    sport: m.sport?.slug || 'football',
    kickoff: m.kickoffTime ? new Date(m.kickoffTime).toISOString() : null,
    status: m.status || 'scheduled',
    homeScore: m.homeScore ?? null,
    awayScore: m.awayScore ?? null,
    odds,
  };
}

/**
 * Fixtures that bots can build challenges on: starting soon, not yet
 * finished, and not already 15 minutes into play.
 */
export async function upcomingMatchSnapshots(limit = 10, withinHours = 48): Promise<MatchSnapshot[]> {
  let all: UnifiedMatch[] = [];
  try {
    all = await getAllMatches();
  } catch {
    return [];
  }

  const now = Date.now();
  const latest = now + withinHours * 3_600_000;

  return all
    .filter(m => m.status === 'scheduled' || m.status === 'live')
    .filter(m => {
      const ko = m.kickoffTime ? new Date(m.kickoffTime).getTime() : 0;
      if (!ko || Number.isNaN(ko)) return false;
      if (ko < now - 15 * 60_000) return false;
      return ko <= latest;
    })
    .sort((a, b) => new Date(a.kickoffTime).getTime() - new Date(b.kickoffTime).getTime())
    .slice(0, limit)
    .map(toMatchSnapshot);
}
