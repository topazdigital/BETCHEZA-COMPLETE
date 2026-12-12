/**
 * Competition display names.
 *
 * Feeds send the same league in many spellings ("German 2 Bundesliga",
 * "2. Bundesliga", "German Bundesliga", "Eastern Conference Playoffs Final").
 * This helper turns them into one clear name so lists, breadcrumbs and logos
 * always agree. It only rewrites names we know — anything else passes through
 * unchanged.
 */
const NAME_RULES: Array<{ test: RegExp; name: string }> = [
  // Germany
  { test: /^(german\s+)?2\.?\s*bundesliga$/i, name: '2. Bundesliga' },
  { test: /^german\s+bundesliga$/i, name: 'Bundesliga' },
  // England
  { test: /^(english|england)\s+premier\s+league$/i, name: 'Premier League' },
  { test: /^barclays\s+premier\s+league$/i, name: 'Premier League' },
  { test: /^(english|sky\s*bet)\s+championship$/i, name: 'EFL Championship' },
  // Spain / Italy / France / Portugal
  { test: /^(spanish|spain)\s+la\s*liga.*$/i, name: 'La Liga' },
  { test: /^la\s*liga\s+(ea\s*sports|santander|bbva)$/i, name: 'La Liga' },
  { test: /^(italian|italy)\s+serie\s+a.*$/i, name: 'Serie A' },
  { test: /^serie\s+a\s+(tim|enilive)$/i, name: 'Serie A' },
  { test: /^(french|france)\s+ligue\s+1.*$/i, name: 'Ligue 1' },
  { test: /^ligue\s+1\s+(uber\s*eats|mcdonald'?s)$/i, name: 'Ligue 1' },
  { test: /^liga\s+(nos|portugal.*)$/i, name: 'Primeira Liga' },
  // Europe
  { test: /^uefa\s+champions\s+league$/i, name: 'Champions League' },
  { test: /^uefa\s+europa\s+league$/i, name: 'Europa League' },
  { test: /^uefa\s+conference\s+league$/i, name: 'Conference League' },
  { test: /^europa\s+conference\s+league$/i, name: 'Conference League' },
  // Turkey / Saudi / Netherlands
  { test: /^(turkish\s+)?s[üu]per\s*lig$/i, name: 'Turkish Super Lig' },
  { test: /^saudi\s+(professional\s+football|arabian|pro)\s+league$/i, name: 'Saudi Pro League' },
  { test: /^dutch\s+eredivisie$/i, name: 'Eredivisie' },
  { test: /^club\s+friendl(y|ies)$/i, name: 'Club Friendlies' },
  // USA playoffs — the feed names the bracket round, not the competition.
  { test: /(eastern|western)\s+conference\s+playoffs?/i, name: 'MLS Playoffs' },
  { test: /^mls\s+(cup\s+)?playoffs?$/i, name: 'MLS Playoffs' },
]

export function leagueDisplayName(name?: string | null): string {
  const raw = (name || '').trim()
  if (!raw) return ''
  for (const rule of NAME_RULES) {
    if (rule.test.test(raw)) return rule.name
  }
  return raw
}
