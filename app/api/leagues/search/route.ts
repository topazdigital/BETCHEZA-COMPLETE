import { NextRequest, NextResponse } from 'next/server';
import { ALL_LEAGUES } from '@/lib/sports-data';
import { COMMON_LEAGUE_ALIASES, ESPN_LEAGUE_ALIASES } from '@/lib/league-aliases';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface LeagueHit {
  name: string;
  slug: string;
  country?: string;
}

/**
 * Type-ahead for league names, used by the tipster signup form.
 * Ranking: alias hit, then name starts with the query, then name contains it.
 */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();
  if (q.length < 2) {
    return NextResponse.json({ leagues: [] }, { headers: { 'Cache-Control': 'no-store' } });
  }

  // Rank what people mean first: an exact name, then a known code, then a
  // name that starts with the text, a word that starts with it, and finally
  // any name that contains it.
  const score = (name: string): number => {
    const n = name.toLowerCase();
    if (n === q) return 0;
    if (n.startsWith(q)) return 2;
    if (n.split(/[\s&]+/).some((word) => word.startsWith(q))) return 3;
    return 4;
  };

  const aliasSlug = COMMON_LEAGUE_ALIASES[q] || ESPN_LEAGUE_ALIASES[q];

  const ranked = ALL_LEAGUES
    .filter((l) => l.name.toLowerCase().includes(q) || aliasSlug === l.slug)
    .map((l) => ({ league: l, rank: score(l.name) }))
    .sort((a, b) => a.rank - b.rank || a.league.tier - b.league.tier)
    .slice(0, 8);

  const hits: LeagueHit[] = ranked.map((r) => ({
    name: r.league.name,
    slug: r.league.slug,
    country: r.league.country,
  }));

  // A short code such as "epl" or "kpl" goes to the top.
  if (aliasSlug && !hits.some((h) => h.slug === aliasSlug)) {
    const league = ALL_LEAGUES.find((l) => l.slug === aliasSlug);
    if (league) hits.unshift({ name: league.name, slug: league.slug, country: league.country });
  }

  hits.splice(8);

  return NextResponse.json({ leagues: hits }, { headers: { 'Cache-Control': 'no-store' } });
}
