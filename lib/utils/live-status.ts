/**
 * Sport-aware live status label.
 *
 * - Soccer / football / rugby use minute counters (e.g. "67'").
 * - Stoppage time shows the real added minute: "90+3'", "105+1'".
 * - Halftime / extra time / penalty shootout get explicit labels.
 * - Sports where the API `minute` field really means "current period"
 *   are translated to human-friendly period labels (Q1 / Set 3 / Inn 5 / Rd 4 / P2).
 *
 * `rawClock` is the upstream clock string when it exists (e.g. "45+2",
 * "90+4", "67:31", "12"). It wins over `minute` because it keeps the
 * added-time offset that a plain number cannot show.
 */

type Clock = { base: number; added: number }

/** Read an upstream clock string: "45+2", "90+4'", "67:31", "12'", "67". */
function parseClock(rawClock?: string): Clock | null {
  if (!rawClock) return null
  const text = rawClock.trim()
  const plus = text.match(/^(\d+)(?:\s*\+\s*(\d+))'?$/)
  if (plus) return { base: parseInt(plus[1], 10), added: plus[2] ? parseInt(plus[2], 10) : 0 }
  const mmss = text.match(/^(\d+):(\d{1,2})$/)
  if (mmss) {
    const base = parseInt(mmss[1], 10)
    const secs = parseInt(mmss[2], 10)
    // "45:00" counts up, "12:30 remaining" is handled by the caller (not here).
    if (secs >= 60) return { base: base + 1, added: 0 }
    return { base, added: 0 }
  }
  const plain = text.match(/^(\d+)'?$/)
  if (plain) return { base: parseInt(plain[1], 10), added: 0 }
  return null
}

/**
 * Full clock text for a minute-ticking sport.
 * 91 -> "90+1'", 105 -> "105'" (still regular extra time), 107 -> "105+2'".
 */
export function liveClockText(minute: number, rawClock?: string): string {
  const parsed = parseClock(rawClock)
  const base = parsed ? parsed.base : Math.max(0, minute)
  const added = parsed ? parsed.added : 0
  if (added > 0) return `${base}+${added}'`
  if (base > 105 && base <= 120) return `105+${base - 105}'`
  if (base > 90 && base <= 105) return `90+${base - 90}'`
  return `${base}'`
}

export function liveStatusLabel(
  sportSlug: string,
  status: string,
  minute?: number,
  rawClock?: string,
): string {
  if (status === 'halftime' || status === 'ht') return 'HT'
  if (status === 'penalties' || status === 'pen') return 'PEN'
  const m = minute ?? 0

  const ticks = sportSlug === 'soccer' || sportSlug === 'football' || sportSlug === 'rugby'

  if (status === 'extra_time') {
    if (!ticks) return 'ET'
    if (m >= 90 || rawClock) return liveClockText(m || 90, rawClock)
    return 'ET'
  }

  switch (sportSlug) {
    case 'basketball':
    case 'american-football':
      return m > 0 ? `Q${Math.min(m, 4)}` : 'LIVE'
    case 'tennis':
      return m > 0 ? `Set ${m}` : 'LIVE'
    case 'baseball':
      return m > 0 ? `Inn ${m}` : 'LIVE'
    case 'ice-hockey':
    case 'hockey':
      return m > 0 ? `P${Math.min(m, 3)}` : 'LIVE'
    case 'mma':
    case 'boxing':
      return m > 0 ? `Rd ${m}` : 'LIVE'
    case 'cricket':
      return m > 0 ? `Inn ${m}` : 'LIVE'
    case 'volleyball':
    case 'table-tennis':
      return m > 0 ? `Set ${m}` : 'LIVE'
    case 'soccer':
    case 'football':
    case 'rugby':
      // 0 means the ball has not gone live yet — never print "0'".
      return m <= 0 && !rawClock ? 'LIVE' : liveClockText(m, rawClock)
    default:
      return m > 0 ? `${m}'` : 'LIVE'
  }
}

export function isMinuteTickingSport(sportSlug: string): boolean {
  return sportSlug === 'soccer' || sportSlug === 'football' || sportSlug === 'rugby'
}

export function isLiveMatchStatus(status: string): boolean {
  return status === 'live' || status === 'halftime' || status === 'extra_time' || status === 'penalties';
}
