import { ALL_LEAGUES } from '@/lib/sports-data';
import { COMMON_LEAGUE_ALIASES, ESPN_LEAGUE_ALIASES } from '@/lib/league-aliases';

/**
 * Turn a free-text specialty ("EPL", "La Liga", "KPL") into the public
 * league page URL. Returns null when the text is not a league (for example
 * "BTTS & Over 2.5"), so callers can keep it as plain text.
 */
export function leagueHrefForName(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();

  const exact = ALL_LEAGUES.find((l) => l.name.toLowerCase() === lower);
  if (exact) return `/leagues/${exact.slug}`;

  const bySlug = ALL_LEAGUES.find((l) => l.slug === lower);
  if (bySlug) return `/leagues/${bySlug.slug}`;

  const alias = COMMON_LEAGUE_ALIASES[lower] || ESPN_LEAGUE_ALIASES[lower];
  if (alias) {
    const league = ALL_LEAGUES.find((l) => l.slug === alias);
    if (league) return `/leagues/${league.slug}`;
  }

  // Long-enough text only, so "Over" does not match "Over 2.5" style words.
  if (lower.length >= 6) {
    const partial = ALL_LEAGUES.find((l) => l.name.toLowerCase().includes(lower));
    if (partial) return `/leagues/${partial.slug}`;
  }

  return null;
}
