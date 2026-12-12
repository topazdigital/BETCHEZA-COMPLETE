/**
 * Match importance ranking.
 *
 * The home page "Today's Top Matches" card must lead with the fixtures people
 * care about most: big clubs from the big competitions. When a day has no
 * elite fixture at all (a quiet Tuesday), the caller can fall back to the
 * watchlist mode and show the next big games instead of empty space.
 *
 * Nothing here invents odds or scores — it only sorts matches we already have.
 */

/** Clubs that pull the biggest audience. Lower-case, matched by includes(). */
const BIG_CLUBS = [
  // England
  'manchester united', 'man utd', 'manchester city', 'man city', 'liverpool',
  'arsenal', 'chelsea', 'tottenham', 'newcastle', 'aston villa',
  // Spain
  'real madrid', 'barcelona', 'atletico madrid', 'atletico', 'sevilla', 'real betis',
  // Germany
  'bayern munich', 'bayern', 'borussia dortmund', 'dortmund', 'bayer leverkusen',
  'rb leipzig', 'eintracht frankfurt',
  // Italy
  'juventus', 'inter', 'internazionale', 'ac milan', 'milan', 'napoli', 'roma', 'lazio',
  // France
  'paris saint-germain', 'psg', 'marseille', 'monaco', 'lyon',
  // Europe / rest
  'benfica', 'porto', 'sporting cp', 'ajax', 'psv', 'feyenoord', 'celtic', 'rangers',
  'galatasaray', 'fenerbahce', 'besiktas',
  // Africa (Kenya audience)
  'gor mahia', 'afc leopards', 'al ahly', 'zamalek', 'kaizer chiefs', 'mamelodi sundowns',
  // Americas
  'flamengo', 'palmeiras', 'boca juniors', 'river plate', 'inter miami',
  'la galaxy', 'club america', 'monterrey', 'tigres',
  // Global cups
  'al hilal', 'al nassr', 'al ittihad', 'inter miami cf',
]

/** Competitions that make a fixture "big" on their own. */
const BIG_COMPETITIONS = [
  'premier league', 'la liga', 'bundesliga', 'serie a', 'ligue 1',
  'champions league', 'europa league', 'conference league',
  'fa cup', 'copa del rey', 'coppa italia', 'dfb pokal', 'coupe de france',
  'carabao cup', 'efl cup', 'community shield', 'super cup',
  'africa cup of nations', 'afcon', 'world cup', 'euro ', 'copa america',
  'copa libertadores', 'mls', 'liga mx', 'saudi pro league', 'eredivisie',
  'primeira liga', 'turkish super lig', 'scottish premiership', 'efl championship',
  'caf champions league', 'kenya premier league',
]

export interface RankableMatch {
  id: string | number
  status?: string
  kickoffTime?: string | Date
  homeTeam?: { name?: string } | null
  awayTeam?: { name?: string } | null
  league?: { name?: string } | null
  sport?: { slug?: string } | null
  odds?: { home?: number; draw?: number; away?: number } | null
}

function includesAny(haystack: string, needles: string[]): boolean {
  return needles.some((n) => haystack.includes(n))
}

/** True when the fixture involves a big club or sits in a big competition. */
export function isTopFixture(match: RankableMatch): boolean {
  const home = (match.homeTeam?.name || '').toLowerCase()
  const away = (match.awayTeam?.name || '').toLowerCase()
  const league = (match.league?.name || '').toLowerCase()
  if (home && includesAny(home, BIG_CLUBS)) return true
  if (away && includesAny(away, BIG_CLUBS)) return true
  if (league && includesAny(league, BIG_COMPETITIONS)) return true
  return false
}

/** Higher score = more important fixture. */
export function matchImportance(match: RankableMatch): number {
  const home = (match.homeTeam?.name || '').toLowerCase()
  const away = (match.awayTeam?.name || '').toLowerCase()
  const league = (match.league?.name || '').toLowerCase()
  let score = 0
  if (home && includesAny(home, BIG_CLUBS)) score += 40
  if (away && includesAny(away, BIG_CLUBS)) score += 40
  if (league && includesAny(league, BIG_COMPETITIONS)) score += 20
  if (match.sport?.slug === 'soccer' || match.sport?.slug === 'football') score += 10
  // A live or in-progress game is always worth a slot.
  if (match.status === 'live' || match.status === 'halftime' || match.status === 'extra_time' || match.status === 'penalties') score += 25
  // Real market prices mean the bookmakers cover it.
  if (match.odds?.home && match.odds?.away) score += 5
  return score
}

/**
 * Sort by importance, then by kick-off time. A stable sort keeps the API order
 * for equal scores, so nothing disappears from the list.
 */
export function rankTopMatches<T extends RankableMatch>(matches: T[], limit = 3): T[] {
  return [...matches]
    .sort((a, b) => {
      const diff = matchImportance(b) - matchImportance(a)
      if (diff !== 0) return diff
      const at = a.kickoffTime ? new Date(a.kickoffTime).getTime() : 0
      const bt = b.kickoffTime ? new Date(b.kickoffTime).getTime() : 0
      return at - bt
    })
    .slice(0, limit)
}

/** True when at least one fixture on the list is a top fixture. */
export function hasTopFixture(matches: RankableMatch[]): boolean {
  return matches.some(isTopFixture)
}
