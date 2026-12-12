"use client"

export const dynamic = 'force-dynamic';

import { useState, use, useEffect, useRef, useCallback } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import useSWR from "swr"
import {
  ArrowLeft, Clock, Radio, Share2, Bookmark, CheckCircle2,
  Trophy, BarChart3, Shirt, Newspaper, MapPin, Tv,
  TrendingUp, Award, ChevronUp, ChevronDown, Minus,
  Users, Zap, AlertTriangle, RotateCcw, Target,
  Star, ThumbsUp, ThumbsDown, MessageCircle, Lock, ChevronRight,
  Calendar, Pencil, Bell, BellOff,
  PieChart, Scale, Activity, Lightbulb,
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { useAuthModal } from "@/contexts/auth-modal-context"
import { Spinner } from "@/components/ui/spinner"
import { TeamLogo, LeagueLogo } from "@/components/ui/team-logo"
import { PlayerAvatar } from "@/components/ui/player-avatar"
import { cn } from "@/lib/utils"
import { teamHref, playerHref, tipsterHref, slugify } from "@/lib/utils/slug"
import { ALL_LEAGUES } from "@/lib/sports-data"
import { resolveLeagueSlug } from "@/lib/league-aliases"
import { leagueDisplayName } from "@/lib/utils/league-name"
import { formatTime, formatDate, getBrowserTimezone, getDayLabel } from "@/lib/utils/timezone"
import { FlagIcon } from "@/components/ui/flag-icon"
import { liveStatusLabel } from "@/lib/utils/live-status"
import { matchToSlug } from "@/lib/utils/match-url"
import { AIMultiMarket } from "@/components/ai/ai-multi-market"
import { AddTipForm } from "@/components/matches/add-tip-form"
import { MatchFacts } from "@/components/matches/match-facts"
import { BestBetCard } from "@/components/matches/best-bet-card"
import { MatchHero } from "@/components/matches/match-hero"
import { MatchPredictionCard } from "@/components/matches/match-prediction-card"
import { MatchAnalysisGrid, QuickLinksCard, type StatRow } from "@/components/matches/match-analysis-grid"
import { getBestPick } from "@/lib/predictions/best-pick"
import { WinnerVote } from "@/components/matches/winner-vote"
import { useAuth } from "@/contexts/auth-context"
import { useMatches } from "@/lib/hooks/use-matches"
import { useBetSlip } from "@/contexts/bet-slip-context"
import { isMinuteTickingSport, isLiveMatchStatus } from "@/lib/utils/live-status"
import { useMatchNotify } from "@/lib/hooks/use-match-notify"
import { SgoOddsPanel } from "@/components/matches/sgo-odds-panel"

// Sports where a draw is not a possible outcome (so the vote widget hides it).
const NO_DRAW_SPORTS = new Set([
  'basketball', 'tennis', 'baseball', 'ice-hockey', 'hockey',
  'american-football', 'football-american', 'volleyball', 'mma', 'boxing',
  'esports', 'darts', 'snooker',
])

interface PageProps { params: Promise<{ id: string }> }

interface Player {
  id?: string
  name: string
  fullName?: string
  position?: string
  jersey?: string
  starter: boolean
  headshot?: string
}
interface TeamRoster {
  teamId?: string
  teamName?: string
  teamLogo?: string
  formation?: string
  coach?: string
  starting: Player[]
  bench: Player[]
}
interface Lineups { home: TeamRoster | null; away: TeamRoster | null }
interface BookmakerOdd {
  bookmaker: string
  home: number
  draw?: number
  away: number
  spread?: { value: number; homePrice: number; awayPrice: number }
  total?: { value: number; overPrice: number; underPrice: number }
  /** Per-side deeplinks to the book's bet slip (SGO-only). */
  links?: { home?: string; draw?: string; away?: string }
}
interface H2HGame {
  matchId?: string
  date: string
  league?: string
  home: { name: string; logo?: string; score?: number }
  away: { name: string; logo?: string; score?: number }
}
interface StandingRow {
  teamId?: string
  teamName?: string
  teamLogo?: string
  played: number
  won: number
  drawn: number
  lost: number
  goalsFor?: number
  goalsAgainst?: number
  goalDifference?: number
  points: number
  position?: number
}
interface StandingsGroup { header?: string; rows: StandingRow[] }
interface NewsItem {
  id?: string
  headline?: string
  description?: string
  published?: string
  image?: string
  link?: string
  source?: string
}
interface LeaderItem {
  team?: string
  teamId?: string
  category?: string
  athlete?: string
  athleteId?: string
  headshot?: string
  value?: string
}
interface MatchEvent {
  id: string
  minute: string
  type: 'goal' | 'own_goal' | 'penalty_goal' | 'yellow_card' | 'red_card' | 'yellow_red_card' | 'substitution' | 'var' | 'other'
  side: 'home' | 'away'
  playerName?: string
  playerId?: string
  playerOut?: string
  playerOutId?: string
  assistName?: string
  assistId?: string
  homeScore?: number
  awayScore?: number
  description?: string
  period?: number
}
interface SegmentBreakdown {
  variant: 'quarters' | 'periods' | 'innings' | 'sets' | 'rounds' | 'generic'
  labels: string[]
  home: number[]
  away: number[]
  totals?: { home: number; away: number }
}
interface MarketOutcome { name: string; price: number; point?: number }
interface MatchMarket { key: string; name: string; outcomes: MarketOutcome[]; isDerived?: boolean }
interface MatchDetails {
  match: {
    id: string
    homeTeam: { name: string; logo?: string; form?: string; record?: string; espnTeamId?: string; leagueSlug?: string }
    awayTeam: { name: string; logo?: string; form?: string; record?: string; espnTeamId?: string; leagueSlug?: string }
    kickoffTime: string
    status: string
    homeScore: number | null
    awayScore: number | null
    minute?: number
    period?: number
    league: { name: string; country: string; countryCode: string; slug?: string }
    sport: { name: string; slug: string; icon: string }
    odds?: { home: number; draw?: number; away: number; bookmaker?: string }
    oddsIsComputed?: boolean
    markets?: MatchMarket[]
    venue?: string
    venueCity?: string
    venueCountry?: string
    attendance?: number
    broadcasts?: string[]
    legInfo?: string
    roundName?: string
    aggregateScore?: { home: number; away: number }
  }
  bookmakerOdds: BookmakerOdd[]
  lineups: Lineups | null
  h2h: H2HGame[] | null
  standings: StandingsGroup[] | null
  news: NewsItem[]
  leaders: LeaderItem[]
  matchEvents: MatchEvent[]
  segmentBreakdown: SegmentBreakdown | null
  teamStats: TeamStatsBlock | null
  hasRealOdds: boolean
  hasLineups: boolean
  hasStandings: boolean
  hasH2H: boolean
  hasEvents: boolean
  hasTeamStats: boolean
}

interface TeamStatRow {
  name: string
  label: string
  abbreviation?: string
  displayValue: string
}
interface TeamStatsBlock {
  home: { team?: { id?: string; displayName?: string; abbreviation?: string; logo?: string }; stats: TeamStatRow[] }
  away: { team?: { id?: string; displayName?: string; abbreviation?: string; logo?: string }; stats: TeamStatRow[] }
}

interface TipsterInfo {
  id: string
  username?: string
  avatar?: string
  displayName: string
  totalTips: number
  wonTips: number
  winRate: number
  roi: number
  streak: number
  rank: number
  isPremium: boolean
  monthlyPrice: number
  followers: number
  verified: boolean
}
interface MatchTip {
  id: string
  matchId: string
  prediction: string
  market: string
  odds: number
  stake: number
  confidence: number
  analysis: string
  isPremium: boolean
  status: string
  settledByProb?: boolean
  likes: number
  liked?: boolean
  dislikes: number
  comments: number
  createdAt: string
  tipster: TipsterInfo
}

interface TipCommentDto {
  id: string
  authorName: string
  content: string
  createdAt: string
}
interface TipsData { tips: MatchTip[]; total: number }

const fetcher = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error('Failed to fetch')
  return res.json()
}

// Slug → emoji. NOTE: in this app the sport with id=1 is "Football" (soccer)
// with slug 'football' — id=5 is American Football with slug 'american-football'.
// So `football` must render the soccer ball, not the American football.
const SPORT_EMOJI: Record<string, string> = {
  soccer: '⚽', football: '⚽',
  'american-football': '🏈',
  basketball: '🏀', tennis: '🎾',
  baseball: '⚾', hockey: '🏒', 'ice-hockey': '🏒',
  mma: '🥊', boxing: '🥊', cricket: '🏏',
  rugby: '🏉', golf: '⛳',
  'formula-1': '🏎️', racing: '🏎️', motogp: '🏍️', nascar: '🏁',
  volleyball: '🏐', 'beach-volleyball': '🏐',
  handball: '🤾', 'water-polo': '🤽', 'field-hockey': '🏑',
  futsal: '⚽', lacrosse: '🥍', 'aussie-rules': '🏉',
  snooker: '🎱', darts: '🎯', 'table-tennis': '🏓', badminton: '🏸',
  squash: '🎾', cycling: '🚴', athletics: '🏃', swimming: '🏊',
  wrestling: '🤼', 'horse-racing': '🐎',
  esports: '🎮', chess: '♟️', 'ski-jumping': '⛷️',
}

function FormBadge({ result }: { result: string }) {
  const r = result.toUpperCase()
  return (
    <span className={cn(
      "flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold text-white",
      r === 'W' && "bg-emerald-500",
      r === 'D' && "bg-amber-500",
      r === 'L' && "bg-rose-500",
      !['W', 'D', 'L'].includes(r) && "bg-muted-foreground"
    )}>{r}</span>
  )
}

function EventIcon({ type }: { type: MatchEvent['type'] }) {
  if (type === 'goal') return <span className="text-base">⚽</span>
  if (type === 'own_goal') return <span className="text-base">🔴</span>
  if (type === 'penalty_goal') return <span className="text-base">⚽</span>
  if (type === 'yellow_card') return <span className="inline-block h-4 w-3 rounded-sm bg-yellow-400 shadow-sm" />
  if (type === 'red_card') return <span className="inline-block h-4 w-3 rounded-sm bg-rose-500 shadow-sm" />
  if (type === 'yellow_red_card') return <span className="inline-block h-4 w-3 rounded-sm bg-orange-500 shadow-sm" />
  if (type === 'substitution') return <RotateCcw className="h-4 w-4 text-sky-400" />
  if (type === 'var') return <Tv className="h-4 w-4 text-violet-400" />
  return <Zap className="h-4 w-4 text-muted-foreground" />
}

// ---- Live Minute Timer ----
// IMPORTANT: We mirror the match-card behaviour exactly: trust the API's
// `minute` field as the source of truth (ESPN updates it every poll, our
// SWR refreshInterval is 20 s). Between polls we tick the clock locally
// for soccer / football / rugby so the seconds keep moving naturally —
// but we always anchor to the API value rather than to kickoff time
// (kickoff-based ticking was wrong for delayed kick-offs, halftime, ET).
function useLiveMinute(storedMinute: number | undefined, status: string, sportSlug: string = 'soccer', kickoffTime?: string, liveClock?: string) {
  const [minute, setMinute] = useState(storedMinute ?? 0)
  const isLive = status === 'live' || status === 'extra_time' || status === 'penalties'
  const isHalftime = status === 'halftime'
  const ticksByMinute = sportSlug === 'soccer' || sportSlug === 'football' || sportSlug === 'rugby'

  // Reset local minute whenever the API hands us a fresh value.
  useEffect(() => { setMinute(storedMinute ?? 0) }, [storedMinute])

  useEffect(() => {
    if (liveClock) {
      const text = liveClock.trim()
      const plus = text.match(/^(\d+)(?:\+(\d+))?'?$/)
      const mmss = text.match(/^(\d+):(\d+)$/)
      const hasRemaining = /remaining|left/i.test(text)
      if (plus) {
        setMinute(parseInt(plus[1], 10) + (plus[2] ? parseInt(plus[2], 10) : 0))
        return
      }
      if (mmss) {
        const mins = parseInt(mmss[1], 10)
        const secs = parseInt(mmss[2], 10)
        const elapsed = hasRemaining ? Math.max(0, mins - (secs > 0 ? 1 : 0)) : mins
        setMinute(status === 'halftime' ? 45 : elapsed)
        return
      }
      const plain = text.match(/^(\d+)$/)
      if (plain) {
        setMinute(parseInt(plain[1], 10))
        return
      }
    }
    if (isHalftime) { setMinute(45); return }
    if (!isLive || !ticksByMinute || !kickoffTime) return
    const kickoff = new Date(kickoffTime).getTime()
    const tick = () => {
      const elapsed = Math.max(0, Math.floor((Date.now() - kickoff + 60000) / 60000))
      setMinute(Math.min(elapsed, 120))
    }
    tick()
    const id = setInterval(tick, 15_000)
    return () => clearInterval(id)
  }, [isLive, isHalftime, ticksByMinute, kickoffTime, liveClock, status])

  return minute
}

// ---- Formation Pitch Component ----
//
// Player position bucketing — the previous implementation just sliced the
// starters list into `[1, ...formation]` chunks which only worked when the
// upstream rank matched the formation segments exactly. That broke for any
// formation with multiple midfield lines (4-2-3-1, 4-1-2-1-2, 3-4-1-2, …):
// CDMs ended up next to CAMs, wingers landed in the midfield row, etc.
//
// The new approach classifies every starter into a granular role bucket
// (GK/DEF/DM/CM/AM/WING/FW) using the position abbreviation, then
// allocates each formation row from its preferred bucket — falling back to
// neighbouring buckets when a team's lineup doesn't perfectly fit the named
// shape.
type Role = 'GK' | 'DEF' | 'DM' | 'CM' | 'AM' | 'WING' | 'FW'

// ESPN encodes lateral position as a dash-suffix: "CD-L", "CM-R", "CF-L" etc.
// Extract it so the rest of the logic can stay position-agnostic.
function espnSuffix(pos: string): 'L' | 'R' | 'C' {
  if (pos.endsWith('-L')) return 'L'
  if (pos.endsWith('-R')) return 'R'
  return 'C'
}

function classifyPlayer(p: Player): Role {
  const pos = (p.position || '').toUpperCase().trim()
  if (!pos) return 'CM'

  if (pos === 'G' || pos === 'GK' || pos.startsWith('GOAL')) return 'GK'

  // Defensive midfielders
  if (/CDM|DMF|^DM\b|DEFENSIVE\s*MID/.test(pos)) return 'DM'
  // Attacking midfielders — ESPN uses bare "AM" for this role
  if (/CAM|AMF|^AM$|ATTACK.*MID|SS\b|SECONDARY/.test(pos)) return 'AM'
  // Wide players / wing-midfielders (LM/RM in ESPN = wide midfielders)
  if (/^LW\b|^RW\b|WING|^LM\b|^RM\b|LWF|RWF/.test(pos)) return 'WING'
  // Central midfielders — ESPN: CM, CM-L, CM-R, MF, M
  if (/^CM\b|^MC|MIDFIELD|^M\b|^MF\b/.test(pos)) return 'CM'
  // Forwards — ESPN: CF, CF-L, CF-R, ST, FW, F
  if (/^CF\b|^ST\b|^FW\b|^F\b|STRIK|FORWARD/.test(pos)) return 'FW'
  // Defenders — ESPN uses both CB *and* CD (Center Defender) for centre-backs
  if (/^CB\b|^CD\b|^LB\b|^RB\b|^LWB|^RWB|^SW\b|DEFEND|BACK|^D\b|^DF\b/.test(pos)) return 'DEF'
  return 'CM'
}

// For a formation with `n` lines (excluding GK), what role does each line
// represent from defence to attack?
function rolesForLines(n: number): Role[] {
  if (n <= 1) return ['CM']
  if (n === 2) return ['DEF', 'FW']
  if (n === 3) return ['DEF', 'CM', 'FW']
  if (n === 4) return ['DEF', 'DM', 'AM', 'FW']
  if (n === 5) return ['DEF', 'DM', 'CM', 'AM', 'FW']
  // Anything more exotic — fall back to generic mid lines between DEF/FW.
  const out: Role[] = ['DEF']
  for (let i = 0; i < n - 2; i++) out.push('CM')
  out.push('FW')
  return out
}

// When a row's preferred bucket is empty/short, fall back to neighbouring
// buckets in priority order. Tuned so wingers can fill an attacking row,
// CMs can fill a DM gap, etc.
const FALLBACK: Record<Role, Role[]> = {
  GK:   ['GK'],
  DEF:  ['DEF', 'DM'],
  DM:   ['DM', 'CM', 'DEF'],
  CM:   ['CM', 'AM', 'DM', 'WING'],
  AM:   ['AM', 'CM', 'WING'],
  WING: ['WING', 'AM', 'FW', 'CM'],
  FW:   ['FW', 'WING', 'AM'],
}

// L → C → R so a row reads left-flank to right-flank.
// ESPN encodes side as a dash-suffix ("CD-L", "CM-R") rather than a prefix,
// so we check the suffix first and fall back to leading-letter for classic
// abbreviations (LB, RB, LW, RW …).
function sideRank(p: Player): number {
  const pos = (p.position || '').toUpperCase()
  const suffix = espnSuffix(pos)
  if (suffix === 'L') return 0
  if (suffix === 'R') return 2
  if (pos.startsWith('L')) return 0
  if (pos.startsWith('R')) return 2
  return 1
}

// Priority for filling the DEF row: pure centre-backs (CB / CD in ESPN) are
// preferred over fullbacks and wing-backs so that in a 3-back formation the
// three CBs fill the defensive line and fullbacks overflow to midfield.
function defPriority(p: Player): number {
  const pos = (p.position || '').toUpperCase()
  if (/^CB\b|^CD\b/.test(pos)) return 0  // Centre-backs: highest priority
  if (/^LWB|^RWB/.test(pos)) return 2    // Wing-backs: lowest (play as mids)
  return 1                                 // Full-backs: middle
}

function parseFormation(f?: string): number[] {
  if (!f) return [4, 4, 2]
  const parts = f.split('-').map(n => parseInt(n, 10)).filter(n => !isNaN(n) && n > 0)
  return parts.length ? parts : [4, 4, 2]
}

interface PitchData {
  team: TeamRoster
  // Columns from defence (back) to attack (front). The first column is the GK.
  columns: Player[][]
}

function buildPitchData(roster: TeamRoster | null): PitchData | null {
  if (!roster || !roster.starting?.length) return null
  const starters = roster.starting.slice(0, 11)
  const formation = parseFormation(roster.formation)

  // Group starters into role buckets, then sort each bucket by side.
  const buckets: Record<Role, Player[]> = {
    GK: [], DEF: [], DM: [], CM: [], AM: [], WING: [], FW: [],
  }
  for (const p of starters) buckets[classifyPlayer(p)].push(p)
  for (const k of Object.keys(buckets) as Role[]) {
    if (k === 'DEF') {
      // Sort DEF bucket by CB-priority first so that in a 3-back formation
      // the centre-backs fill the row before fullbacks/wing-backs do.
      buckets[k].sort((a, b) => {
        const pd = defPriority(a) - defPriority(b)
        if (pd !== 0) return pd
        return sideRank(a) - sideRank(b)
      })
    } else {
      buckets[k].sort((a, b) => sideRank(a) - sideRank(b))
    }
  }

  const lineRoles = rolesForLines(formation.length)
  const roles: Role[] = ['GK', ...lineRoles]
  const counts: number[] = [1, ...formation]

  const columns: Player[][] = roles.map(() => [])

  // First pass: fill each row from its preferred bucket and fallbacks.
  for (let i = 0; i < roles.length; i++) {
    const need = counts[i]
    for (const fb of FALLBACK[roles[i]]) {
      while (columns[i].length < need && buckets[fb].length) {
        columns[i].push(buckets[fb].shift()!)
      }
      if (columns[i].length >= need) break
    }
  }

  // Second pass: any leftover players (rare — happens when classification
  // doesn't match the stated formation) get dropped into whichever row still
  // has the most slack so we never silently lose a starter.
  const leftovers = (Object.keys(buckets) as Role[]).flatMap(k => buckets[k])
  for (const p of leftovers) {
    let best = -1
    let bestSlack = 0
    for (let i = 1; i < counts.length; i++) {
      const slack = counts[i] - columns[i].length
      if (slack > bestSlack) { best = i; bestSlack = slack }
    }
    if (best === -1) best = columns.length - 1 // dump into attack row as a last resort
    columns[best].push(p)
  }

  // Re-sort each non-GK row by side after fallback fills so the column reads
  // L→C→R top-to-bottom.
  for (let i = 1; i < columns.length; i++) {
    columns[i].sort((a, b) => sideRank(a) - sideRank(b))
  }

  return { team: roster, columns }
}

function FormationPitch({ home, away }: { home: TeamRoster | null; away: TeamRoster | null }) {
  if (!home && !away) return null
  const homeData = buildPitchData(home)
  const awayData = buildPitchData(away)

  return (
    <>
      {/* Horizontal pitch — desktop / tablet */}
      <div className="hidden md:block">
        <HorizontalPitch home={homeData} away={awayData} />
      </div>
      {/* Vertical pitch — mobile, gives each player enough room to breathe */}
      <div className="md:hidden">
        <VerticalPitch home={homeData} away={awayData} />
      </div>
    </>
  )
}

function TeamHeader({ team, align }: { team: TeamRoster; align: 'left' | 'right' | 'center' }) {
  const justify = align === 'left' ? 'justify-start' : align === 'right' ? 'justify-end' : 'justify-center'
  return (
    <div className={cn('flex items-center gap-2 px-2 py-1.5', justify)}>
      {align !== 'right' && <TeamLogo teamName={team.teamName || ''} logoUrl={team.teamLogo} size="sm" />}
      <span className="text-xs font-bold text-white/90 truncate">{team.teamName}</span>
      {team.formation && (
        <span className="text-[10px] text-white/60 bg-black/30 px-1.5 py-0.5 rounded-full shrink-0">
          {team.formation}
        </span>
      )}
      {align === 'right' && <TeamLogo teamName={team.teamName || ''} logoUrl={team.teamLogo} size="sm" />}
    </div>
  )
}

// Horizontal pitch — home on the left half, away on the right half.
function HorizontalPitch({ home, away }: { home: PitchData | null; away: PitchData | null }) {
  // Reverse the away columns so its GK sits on the far right and its attack
  // meets home's defence in the middle.
  const awayColumns = away ? [...away.columns].reverse() : []
  return (
    <div
      className="relative overflow-hidden rounded-xl"
      style={{ background: 'linear-gradient(90deg, #1a5c2a 0%, #1e7a35 50%, #1a5c2a 100%)' }}
    >
      <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 600 400" preserveAspectRatio="none">
        <rect x="20" y="20" width="560" height="360" fill="none" stroke="white" strokeWidth="2" />
        <line x1="300" y1="20" x2="300" y2="380" stroke="white" strokeWidth="2" />
        <circle cx="300" cy="200" r="55" fill="none" stroke="white" strokeWidth="2" />
        <circle cx="300" cy="200" r="3" fill="white" />
        <rect x="20" y="110" width="100" height="180" fill="none" stroke="white" strokeWidth="1.5" />
        <rect x="20" y="155" width="50" height="90" fill="none" stroke="white" strokeWidth="1.5" />
        <circle cx="100" cy="200" r="3" fill="white" />
        <rect x="480" y="110" width="100" height="180" fill="none" stroke="white" strokeWidth="1.5" />
        <rect x="530" y="155" width="50" height="90" fill="none" stroke="white" strokeWidth="1.5" />
        <circle cx="500" cy="200" r="3" fill="white" />
      </svg>

      <div className="relative flex items-stretch gap-1 px-2 py-3" style={{ minHeight: 360 }}>
        <div className="flex-1 flex flex-col min-w-0">
          {home && <TeamHeader team={home.team} align="left" />}
          <div className="flex flex-1 items-stretch justify-around gap-0.5">
            {home?.columns.map((col, ci) => (
              <div key={ci} className="flex flex-1 flex-col justify-around items-center gap-1.5 py-1 min-w-0">
                {col.map((p, pi) => <PitchPlayer key={pi} player={p} color="bg-rose-500" />)}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col items-center justify-center opacity-50 px-0.5">
          <div className="w-px flex-1 bg-white/40" />
          <div className="h-2 w-2 my-1 rounded-full bg-white/60" />
          <div className="w-px flex-1 bg-white/40" />
        </div>

        <div className="flex-1 flex flex-col min-w-0">
          {away && <TeamHeader team={away.team} align="right" />}
          <div className="flex flex-1 items-stretch justify-around gap-0.5">
            {awayColumns.map((col, ci) => (
              <div key={ci} className="flex flex-1 flex-col justify-around items-center gap-1.5 py-1 min-w-0">
                {col.map((p, pi) => <PitchPlayer key={pi} player={p} color="bg-sky-500" />)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// Vertical pitch — home on top with attack pointing down, away on bottom
// with attack pointing up. The two attack lines meet at the centre line.
function VerticalPitch({ home, away }: { home: PitchData | null; away: PitchData | null }) {
  // Away rows render top-to-bottom as: FW … DEF, GK. So we don't reverse —
  // the columns array is already back-to-front, which is exactly what we want
  // when the away team is on the bottom half.
  const awayColumnsTopDown = away ? [...away.columns].reverse() : []
  // Home rows render top-to-bottom as: GK, DEF … FW. The columns array is
  // already in the right order.
  const homeColumnsTopDown = home?.columns ?? []
  return (
    <div
      className="relative overflow-hidden rounded-xl"
      style={{ background: 'linear-gradient(180deg, #1a5c2a 0%, #1e7a35 50%, #1a5c2a 100%)' }}
    >
      <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 400 700" preserveAspectRatio="none">
        <rect x="20" y="20" width="360" height="660" fill="none" stroke="white" strokeWidth="2" />
        <line x1="20" y1="350" x2="380" y2="350" stroke="white" strokeWidth="2" />
        <circle cx="200" cy="350" r="55" fill="none" stroke="white" strokeWidth="2" />
        <circle cx="200" cy="350" r="3" fill="white" />
        {/* Home penalty area (TOP) */}
        <rect x="110" y="20" width="180" height="100" fill="none" stroke="white" strokeWidth="1.5" />
        <rect x="155" y="20" width="90" height="50" fill="none" stroke="white" strokeWidth="1.5" />
        <circle cx="200" cy="100" r="3" fill="white" />
        {/* Away penalty area (BOTTOM) */}
        <rect x="110" y="580" width="180" height="100" fill="none" stroke="white" strokeWidth="1.5" />
        <rect x="155" y="630" width="90" height="50" fill="none" stroke="white" strokeWidth="1.5" />
        <circle cx="200" cy="600" r="3" fill="white" />
      </svg>

      <div className="relative flex flex-col px-2 py-2" style={{ minHeight: 540 }}>
        {/* Home — top */}
        <div className="flex-1 flex flex-col min-h-0">
          {home && <TeamHeader team={home.team} align="center" />}
          <div className="flex flex-1 flex-col items-stretch justify-around gap-1">
            {homeColumnsTopDown.map((row, ri) => (
              <div key={ri} className="flex justify-around items-center gap-1 px-2">
                {row.map((p, pi) => <PitchPlayer key={pi} player={p} color="bg-rose-500" />)}
              </div>
            ))}
          </div>
        </div>

        {/* Halfway divider */}
        <div className="flex items-center justify-center gap-2 py-1 opacity-50">
          <div className="h-px flex-1 bg-white/40" />
          <div className="h-2 w-2 rounded-full bg-white/60" />
          <div className="h-px flex-1 bg-white/40" />
        </div>

        {/* Away — bottom */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex flex-1 flex-col items-stretch justify-around gap-1">
            {awayColumnsTopDown.map((row, ri) => (
              <div key={ri} className="flex justify-around items-center gap-1 px-2">
                {row.map((p, pi) => <PitchPlayer key={pi} player={p} color="bg-sky-500" />)}
              </div>
            ))}
          </div>
          {away && <TeamHeader team={away.team} align="center" />}
        </div>
      </div>
    </div>
  )
}

function PitchPlayer({ player, color: _color }: { player: Player; color: string }) {
  // Wrap whole tile in a Link to /players/{id} when we have an ESPN id.
  // Use the shared PlayerAvatar so the headshot fallback chain (player headshot →
  // ESPN /full/<id>.png → ESPN /default/<id>.png → coloured initials) is consistent
  // with the rest of the site instead of falling back to the jersey number when
  // ESPN's full headshot 404s.
  const inner = (
    <div className="flex flex-col items-center gap-0.5 w-12">
      <div className="relative">
        <PlayerAvatar
          id={player.id}
          name={player.name}
          headshot={player.headshot}
          jersey={player.jersey}
          size="md"
          ring="none"
          noLink
          imgClassName="border-2 border-white/50 shadow-lg"
        />
      </div>
      <span className="text-[9px] text-white/90 text-center leading-tight line-clamp-1 w-full text-center px-1">
        {player.name.split(' ').pop() || player.name}
      </span>
    </div>
  )
  if (player.id) {
    return (
      <Link
        href={playerHref(player.name, player.id)}
        title={player.name}
        className="transition-transform hover:scale-110"
      >
        {inner}
      </Link>
    )
  }
  return inner
}

// ---- Compact Hero Timeline Bar ----
// Shows a horizontal progress bar (0–90+ min) with event markers for goals,
// cards and substitutions so users can see the match rhythm at a glance.
function HeroTimeline({ events }: { events: MatchEvent[] }) {
  if (events.length === 0) return null
  // Parse minute string like "45'", "45+2'" → numeric minute for positioning
  function parseMins(min: string | undefined): number {
    if (!min) return 0
    const m = min.replace(/'/g, '').replace(/\+\d+$/, '')
    return Math.max(0, Math.min(95, parseInt(m, 10) || 0))
  }
  const maxMin = 90
  function pct(min: number) { return `${Math.min(100, (min / maxMin) * 100)}%` }

  const eventIcon = (type: string, side: 'home' | 'away') => {
    if (type === 'goal' || type === 'penalty_goal') return '⚽'
    if (type === 'own_goal') return '🔴'
    if (type === 'yellow_card') return '🟨'
    if (type === 'red_card' || type === 'yellow_red_card') return '🟥'
    if (type === 'substitution') return side === 'home' ? '↕' : '↕'
    return '•'
  }

  return (
    <div className="px-3 pb-2">
      <div className="relative h-6 w-full">
        {/* Track */}
        <div className="absolute inset-y-[11px] left-0 right-0 h-[2px] rounded-full bg-white/10" />
        {/* Half-time marker */}
        <div className="absolute inset-y-0 flex flex-col items-center justify-center" style={{ left: pct(45) }}>
          <div className="h-3 w-[1px] bg-white/20" />
        </div>
        {/* Event markers */}
        {events.map((ev, i) => {
          const min = parseMins(ev.minute)
          const isGoal = ev.type === 'goal' || ev.type === 'own_goal' || ev.type === 'penalty_goal'
          const icon = eventIcon(ev.type, ev.side)
          const isHome = ev.side === 'home'
          return (
            <div
              key={ev.id || i}
              className="absolute flex flex-col items-center"
              style={{ left: pct(min), transform: 'translateX(-50%)' }}
              title={`${ev.minute} ${ev.playerName || ''} (${ev.type.replace(/_/g, ' ')})`}
            >
              <span className={cn(
                "text-[8px] leading-none select-none",
                isGoal ? "text-base" : "text-[10px]",
                isHome ? "-translate-y-1" : "translate-y-1",
              )}>
                {icon}
              </span>
            </div>
          )
        })}
      </div>
      {/* Minute labels */}
      <div className="flex justify-between text-[8px] text-white/25 mt-0.5 px-0.5">
        <span>0&apos;</span>
        <span>45&apos;</span>
        <span>90&apos;</span>
      </div>
    </div>
  )
}

// ---- Match Events Timeline ----
function EventsTimeline({ events, homeName, awayName }: { events: MatchEvent[]; homeName: string; awayName: string }) {
  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-center text-muted-foreground">
        <Zap className="h-10 w-10 mb-3 opacity-40" />
        <p className="font-semibold">Match events will appear here</p>
        <p className="text-sm mt-1">Events update live once the match kicks off</p>
      </div>
    )
  }

  return (
    <div className="space-y-1">
      {events.map((ev) => {
        const isHome = ev.side === 'home'
        const isGoal = ev.type === 'goal' || ev.type === 'own_goal' || ev.type === 'penalty_goal'
        return (
          <div key={ev.id} className={cn(
            "grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-2 px-3 rounded-lg transition-colors",
            isGoal ? "bg-primary/10 border border-primary/20" : "hover:bg-muted/50"
          )}>
            {/* Home side */}
            {isHome ? (
              <div className="flex items-center gap-2 justify-end min-w-0">
                <div className="text-right min-w-0">
                  <p className={cn("text-sm font-semibold truncate", isGoal && "text-foreground")}>{ev.playerName || '—'}</p>
                  {ev.type === 'substitution' && ev.playerOut && (
                    <p className="text-[10px] text-rose-400 truncate">↓ {ev.playerOut}</p>
                  )}
                  {ev.assistName && <p className="text-[10px] text-muted-foreground truncate">Assist: {ev.assistName}</p>}
                  {ev.type === 'own_goal' && <p className="text-[10px] text-rose-400">Own Goal</p>}
                  {ev.type === 'penalty_goal' && <p className="text-[10px] text-emerald-400">Penalty</p>}
                </div>
                <EventIcon type={ev.type} />
              </div>
            ) : <div />}

            {/* Center: minute + score snapshot */}
            <div className="flex flex-col items-center">
              <span className="text-xs font-mono font-bold text-muted-foreground w-12 text-center leading-none">
                {ev.minute}
              </span>
              {isGoal && ev.homeScore !== undefined && ev.awayScore !== undefined && (
                <span className="text-[10px] font-bold text-primary mt-0.5">
                  {ev.homeScore}–{ev.awayScore}
                </span>
              )}
            </div>

            {/* Away side */}
            {!isHome ? (
              <div className="flex items-center gap-2 min-w-0">
                <EventIcon type={ev.type} />
                <div className="min-w-0">
                  <p className={cn("text-sm font-semibold truncate", isGoal && "text-foreground")}>{ev.playerName || '—'}</p>
                  {ev.type === 'substitution' && ev.playerOut && (
                    <p className="text-[10px] text-rose-400 truncate">↓ {ev.playerOut}</p>
                  )}
                  {ev.assistName && <p className="text-[10px] text-muted-foreground truncate">Assist: {ev.assistName}</p>}
                  {ev.type === 'own_goal' && <p className="text-[10px] text-rose-400">Own Goal</p>}
                  {ev.type === 'penalty_goal' && <p className="text-[10px] text-emerald-400">Penalty</p>}
                </div>
              </div>
            ) : <div />}
          </div>
        )
      })}
    </div>
  )
}

// ---- Odds Probability Bar ----
function OddsProbBar({ home, draw, away }: { home: number; draw?: number; away: number }) {
  const toProb = (o: number) => Math.round((1 / o) * 100)
  const hp = toProb(home)
  const dp = draw ? toProb(draw) : 0
  const ap = toProb(away)
  const total = hp + dp + ap
  const hPct = Math.round((hp / total) * 100)
  const dPct = Math.round((dp / total) * 100)
  const aPct = 100 - hPct - dPct

  return (
    <div className="space-y-2">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full">
        <div className="bg-emerald-500 transition-all" style={{ width: `${hPct}%` }} />
        {dPct > 0 && <div className="bg-amber-500 transition-all" style={{ width: `${dPct}%` }} />}
        <div className="bg-rose-500 transition-all" style={{ width: `${aPct}%` }} />
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span className="text-emerald-600 font-medium">{hPct}%</span>
        {dPct > 0 && <span className="text-amber-500 font-medium">{dPct}%</span>}
        <span className="text-rose-500 font-medium">{aPct}%</span>
      </div>
    </div>
  )
}

// ---- Sport-specific score breakdown grid ----
// Renders quarters / periods / innings / sets / rounds in a tight, readable grid.
// One component handles every sport — labels and totals come from the API.
function SegmentBreakdownGrid({
  data,
  homeName,
  awayName,
  homeLogo,
  awayLogo,
}: {
  data: SegmentBreakdown
  homeName: string
  awayName: string
  homeLogo?: string
  awayLogo?: string
}) {
  if (!data || data.labels.length === 0) return null

  const heading: Record<SegmentBreakdown['variant'], string> = {
    quarters: 'Quarter-by-quarter',
    periods: 'Period-by-period',
    innings: 'Inning-by-inning',
    sets: 'Set-by-set',
    rounds: 'Round-by-round',
    generic: 'Score by segment',
  }

  // Choose how to colour the winning side per segment (small visual cue).
  const cellClass = (a: number, b: number) =>
    a > b
      ? 'text-emerald-600 dark:text-emerald-400 font-bold'
      : a < b
        ? 'text-muted-foreground'
        : 'text-foreground font-medium'

  return (
    <div className="rounded-xl border border-border bg-card p-3 md:p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {heading[data.variant]}
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[320px] text-center text-sm tabular-nums">
          <thead>
            <tr className="text-[11px] uppercase text-muted-foreground">
              <th className="px-1.5 py-1 text-left font-medium">Team</th>
              {data.labels.map((l) => (
                <th key={l} className="px-1.5 py-1 font-medium">{l}</th>
              ))}
              <th className="px-1.5 py-1 font-semibold text-foreground">T</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-border">
              <td className="px-1.5 py-1.5 text-left">
                <div className="flex items-center gap-2">
                  {homeLogo ? <img src={homeLogo} alt="" className="h-4 w-4 rounded-sm object-contain" /> : null}
                  <span className="truncate text-xs font-medium">{homeName}</span>
                </div>
              </td>
              {data.home.map((v, i) => (
                <td key={i} className={cn('px-1.5 py-1.5', cellClass(v, data.away[i] ?? 0))}>{v}</td>
              ))}
              <td className="px-1.5 py-1.5 text-base font-bold">{data.totals?.home ?? data.home.reduce((a, b) => a + b, 0)}</td>
            </tr>
            <tr className="border-t border-border">
              <td className="px-1.5 py-1.5 text-left">
                <div className="flex items-center gap-2">
                  {awayLogo ? <img src={awayLogo} alt="" className="h-4 w-4 rounded-sm object-contain" /> : null}
                  <span className="truncate text-xs font-medium">{awayName}</span>
                </div>
              </td>
              {data.away.map((v, i) => (
                <td key={i} className={cn('px-1.5 py-1.5', cellClass(v, data.home[i] ?? 0))}>{v}</td>
              ))}
              <td className="px-1.5 py-1.5 text-base font-bold">{data.totals?.away ?? data.away.reduce((a, b) => a + b, 0)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---- Scorers inline display for hero ----
function PlayerLink({ name, id }: { name?: string; id?: string }) {
  if (!name) return <span className="italic text-white/40">?</span>
  const href = id ? `/players/${id}` : `/search?q=${encodeURIComponent(name)}`
  return (
    <Link href={href} className="hover:underline hover:text-white transition-colors" onClick={e => e.stopPropagation()}>
      {name}
    </Link>
  )
}

function ScorersList({ events, side }: { events: MatchEvent[]; side: 'home' | 'away' }) {
  const goals = events.filter(e => e.side === side && (e.type === 'goal' || e.type === 'own_goal' || e.type === 'penalty_goal'))
  if (goals.length === 0) return null
  return (
    <div className={cn("flex flex-col gap-0.5 mt-2", side === 'home' ? "items-end" : "items-start")}>
      {goals.map((g, i) => (
        <span key={i} className={cn("flex items-center gap-1 text-[11px] text-white/80", side === 'home' ? "flex-row-reverse" : "flex-row")}>
          <span>{g.type === 'own_goal' ? '🔴' : '⚽'}</span>
          <span className="flex flex-col" style={{ alignItems: side === 'home' ? 'flex-end' : 'flex-start' }}>
            <span className="flex items-center gap-1">
              <PlayerLink name={g.playerName} id={g.playerId} />
              <span className="text-white/50">{g.minute ? (String(g.minute).endsWith("'") ? g.minute : `${g.minute}'`) : ''}</span>
            </span>
            {g.assistName && (
              <span className="text-[10px] text-white/45 flex items-center gap-0.5">
                <span>↪</span>
                <PlayerLink name={g.assistName} id={g.assistId} />
              </span>
            )}
          </span>
        </span>
      ))}
    </div>
  )
}

export default function MatchDetailPage({ params }: PageProps) {
  const { id } = use(params)
  const timezone = getBrowserTimezone()
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  const { open: openAuthModal } = useAuthModal()
  const [savedMatch, setSavedMatch] = useState(false)
  const { state: notifyState, toggle: toggleNotify } = useMatchNotify(id)
  const [activeTab, setActiveTab] = useState('overview')
  const [showMobileLineups, setShowMobileLineups] = useState(false)
  const [tipSubmitted, setTipSubmitted] = useState<null | { label: string; odds: number }>(null)
  const [shareToast, setShareToast] = useState<string | null>(null)
  // Track the first-mount time so we can show "Loading..." during the cold-cache
  // retry window instead of immediately flashing "Match not found".
  const mountTimeRef = useRef(Date.now())
  // Add-Tip modal — auth-aware: signed-out users see a friendly sign-in prompt
  // INSIDE the modal so they never miss it (the old inline form pushed the
  // CTA below the fold).
  const [tipModalOpen, setTipModalOpen] = useState(false)
  const [tipPrefill, setTipPrefill] = useState<{ marketKey: string; outcome: { name: string; price: number } } | null>(null)
  const openTipWithPrefill = (marketKey: string, outcome: { name: string; price: number }) => {
    setTipPrefill({ marketKey, outcome })
    setTipModalOpen(true)
  }
  const searchParams = useSearchParams()

  // Deep link: /matches/<slug>?tab=tips opens the Betting Tips tab (used by
  // the "All Tips" button on the match lists). Scrolls the tabs into view once.
  useEffect(() => {
    const tab = searchParams?.get('tab')
    if (!tab) return
    const allowed = ['overview', 'stats', 'h2h', 'standings', 'form', 'odds', 'lineups', 'tips', 'news']
    if (!allowed.includes(tab)) return
    setActiveTab(tab)
    const scroll = window.setTimeout(() => {
      const list = document.getElementById('match-tabs')
      list?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      // Bring the deep-linked tab into view horizontally on phones.
      const active = list?.querySelector<HTMLElement>('[role="tab"][data-state="active"]')
      if (list && active) list.scrollTo({ left: Math.max(0, active.offsetLeft - 8), behavior: 'smooth' })
    }, 200)
    return () => window.clearTimeout(scroll)
  }, [searchParams])

  // Keep the selected tab visible in the horizontal tab strip on phones.
  useEffect(() => {
    const list = document.getElementById('match-tabs')
    if (!list) return
    const active = list.querySelector<HTMLElement>(`[role="tab"][data-state="active"]`)
    if (!active) return
    const left = active.offsetLeft - list.clientWidth / 2 + active.clientWidth / 2
    list.scrollTo({ left: Math.max(0, left), behavior: 'smooth' })
  }, [activeTab])

  // Auto-open the tip modal when ?action=tip is in the URL
  // Also reads ?marketKey + ?outcome + ?odds for pre-fill (used by bet slip "Post as Tip")
  useEffect(() => {
    if (searchParams?.get('action') === 'tip') {
      const marketKey = searchParams.get('marketKey')
      const outcome = searchParams.get('outcome')
      const odds = parseFloat(searchParams.get('odds') || '0')
      if (marketKey && outcome && odds > 0) {
        setTipPrefill({ marketKey, outcome: { name: outcome, price: odds } })
      }
      setTipModalOpen(true)
    }
  }, [searchParams])

  // Hydrate the bookmark state from localStorage on mount so the icon
  // reflects whether THIS match is already saved. We persist locally
  // (always available, even when logged out) and also POST to the server
  // when the user is signed in so the bookmark survives device changes.
  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem('betcheza:bookmarks') || '[]'
      const list = JSON.parse(raw) as string[]
      setSavedMatch(list.includes(id))
    } catch { /* ignore */ }
  }, [id])

  const [swrRetryCount, setSwrRetryCount] = useState(0)
  const { data, error, isLoading } = useSWR<MatchDetails>(
    `/api/matches/${encodeURIComponent(id)}/details`,
    fetcher,
    {
      refreshInterval: (latestData: MatchDetails | undefined) => {
        // While the book is still thin, poll fast so the full market set
        // replaces the placeholder in a few seconds, not after a minute.
        const marketCount = latestData?.match?.markets?.length ?? 0
        if (latestData && marketCount < 8) return 3_000
        const s = latestData?.match?.status
        if (s === 'live' || s === 'in_progress') return 30_000
        // Poll every 30s for matches within ±4h of kickoff so we pick up
        // the scheduled → live → finished transition promptly.
        const ko = latestData?.match?.kickoffTime
        if (ko) {
          const koMs = new Date(ko as unknown as string).getTime()
          const now = Date.now()
          if (now > koMs - 3_600_000 && now < koMs + 4 * 3_600_000) return 30_000
        }
        return 60_000
      },
      // Revalidate on focus so returning to a finished-match tab immediately
      // shows the result instead of stuck pre-match data.
      revalidateOnFocus: true,
      dedupingInterval: 15_000,
      // Auto-retry on error for up to 5 attempts (≈15 s window).
      // This covers the cold-cache race where the server's match cache hasn't
      // warmed yet on the first request but will have it on the second.
      onErrorRetry: (_err, _key, _cfg, revalidate, { retryCount }) => {
        setSwrRetryCount(retryCount)
        if (retryCount >= 5) return // Give up after 5 retries
        // Escalating back-off: 2s, 3s, 4s, 5s, 5s
        const delay = Math.min(2000 + retryCount * 1000, 5000)
        setTimeout(() => revalidate({ retryCount }), delay)
      },
    }
  )

  const match0 = data?.match
  const tipsUrl = match0
    ? `/api/matches/${encodeURIComponent(id)}/tips?home=${encodeURIComponent(match0.homeTeam.name)}&away=${encodeURIComponent(match0.awayTeam.name)}`
    : null
  const { data: tipsData } = useSWR<TipsData>(tipsUrl, fetcher, { revalidateOnFocus: true, revalidateOnMount: true, dedupingInterval: 10000 })
  const tips = tipsData?.tips || []

  const match = data?.match

  const toggleBookmark = useCallback(() => {
    const next = !savedMatch
    setSavedMatch(next)
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem('betcheza:bookmarks') || '[]'
        const list = (JSON.parse(raw) as string[]).filter(x => x !== id)
        if (next) list.unshift(id)
        window.localStorage.setItem('betcheza:bookmarks', JSON.stringify(list.slice(0, 200)))
      } catch { /* ignore */ }
    }
    if (isAuthenticated) {
      // Best-effort server sync — fire-and-forget.
      fetch('/api/bookmarks', {
        method: next ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ matchId: id }),
      }).catch(() => { /* ignore network errors */ })
    }
  }, [savedMatch, id, isAuthenticated])

  const handleShare = useCallback(async () => {
    if (!match) return
    const shareUrl = typeof window !== 'undefined' ? window.location.href : ''
    const shareData = {
      title: `${match.homeTeam.name} vs ${match.awayTeam.name}`,
      text: `${match.homeTeam.name} vs ${match.awayTeam.name} • ${match.league.name}`,
      url: shareUrl,
    }
    // Use the Web Share API on mobile/PWA; fall back to clipboard on desktop.
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share(shareData)
        return
      } catch { /* user cancelled — fall through to copy */ }
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareUrl)
        setShareToast('Link copied to clipboard')
        setTimeout(() => setShareToast(null), 2000)
      } catch {
        setShareToast('Could not share')
        setTimeout(() => setShareToast(null), 2000)
      }
    }
  }, [match])

  const { addSelection, isSelected } = useBetSlip()
  const liveClock = (match as { liveClock?: string; period?: string } | null)?.liveClock || (match as { period?: string } | null)?.period

  const isLive = match && isLiveMatchStatus(match.status)
  const FINISHED_STATUS_SET = new Set(['finished', 'ft', 'full-time', 'aet', 'pen', 'post', 'walkover', 'awarded', 'final'])
  const isFinished = !!(match && FINISHED_STATUS_SET.has(match.status))
  const isHalftime = match?.status === 'halftime'
  const isPostponed = match?.status === 'postponed'
  const liveMinute = useLiveMinute(
    match?.minute,
    match?.status || '',
    match?.sport.slug || 'soccer',
    match?.kickoffTime,
    liveClock
  )
  const sportSlug = match?.sport.slug || 'soccer'
  const ticksByMinute = isMinuteTickingSport(sportSlug)
  const liveLabel = liveStatusLabel(sportSlug, match?.status || '', liveMinute, liveClock)

  // Show a spinner while: (a) first load, or (b) an error occurred but we're
  // still within the 19 s cold-cache retry window (server waits 2 s + retries).
  const RETRY_WINDOW_MS = 19_000
  const withinRetryWindow = Date.now() - mountTimeRef.current < RETRY_WINDOW_MS
  const isRetrying = !!error && swrRetryCount < 5 && withinRetryWindow

  if (isLoading || isRetrying) {
    return (
      <div className="flex h-96 flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Spinner className="h-10 w-10" />
          <span className="text-sm text-muted-foreground">Loading match...</span>
        </div>
      </div>
    )
  }

  if (error || !match) {
    return (
      <div className="flex-1 p-8 text-center">
        <div className="text-4xl mb-4">🏟️</div>
        <h1 className="text-2xl font-bold">Match not found</h1>
        <p className="mt-2 text-muted-foreground">This match may no longer be available.</p>
        <Button asChild className="mt-6"><Link href="/matches">Back to Matches</Link></Button>
      </div>
    )
  }

  const { bookmakerOdds, lineups, h2h, standings, news, leaders, matchEvents, segmentBreakdown, teamStats, hasRealOdds, hasTeamStats } = data
  const sport = match.sport?.slug ?? 'soccer'

  // ─── Values for the new hero + analysis cards ───
  const pick = getBestPick(
    match.odds || null,
    match.homeTeam.name,
    match.awayTeam.name,
    match.markets || undefined,
    match.homeTeam.form,
    match.awayTeam.form,
    sport,
  )
  const findStanding = (teamName: string) => {
    for (const group of standings || []) {
      for (const row of group.rows || []) {
        if (row.teamName && row.teamName.toLowerCase() === teamName.toLowerCase()) return row
      }
    }
    return undefined
  }
  const ordinal = (n?: number) => {
    if (!n) return undefined
    const suffix = ['th', 'st', 'nd', 'rd']
    const v = n % 100
    return `${n}${suffix[(v - 20) % 10] || suffix[v] || suffix[0]}`
  }
  const homeStanding = findStanding(match.homeTeam.name)
  const awayStanding = findStanding(match.awayTeam.name)
  const formWins = (form?: string) => {
    const chars = (form || '').replace(/[^WwDdLl]/g, '').slice(-5).toUpperCase()
    return { wins: [...chars].filter(c => c === 'W').length, total: chars.length }
  }
  const homeFormStats = formWins(match.homeTeam.form)
  const awayFormStats = formWins(match.awayTeam.form)
  const statRows: StatRow[] = (teamStats?.home?.stats || []).slice(0, 7).map((row, i) => ({
    label: row.label || row.name,
    home: row.displayValue || '-',
    away: teamStats?.away?.stats?.[i]?.displayValue || '-',
  }))
  const h2hGames = h2h || []
  const h2hHomeWins = h2hGames.filter(g => {
    const hs = g.home.score ?? 0
    const as_ = g.away.score ?? 0
    if (hs === as_) return false
    return (hs > as_ ? g.home.name : g.away.name) === match.homeTeam.name
  }).length
  const h2hDraws = h2hGames.filter(g => (g.home.score ?? 0) === (g.away.score ?? 0)).length
  const h2hAwayWins = Math.max(0, h2hGames.length - h2hHomeWins - h2hDraws)
  const lastMeeting = h2hGames[0]
  const lastMeetingLabel = lastMeeting
    ? `${lastMeeting.home.name} ${lastMeeting.home.score ?? 0} - ${lastMeeting.away.score ?? 0} ${lastMeeting.away.name}${
        lastMeeting.date
          ? ` (${new Date(lastMeeting.date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })})`
          : ''
      }`
    : undefined
  const venueLabel = [match.venue, match.venueCity].filter(Boolean).join(', ')
  // Never claim "won 0 of their last 5" when the feed simply has no form.
  const formSentence = (name: string, stats: { wins: number; total: number }) =>
    stats.total > 0
      ? `${name} have won ${stats.wins} of their last ${stats.total}`
      : `No recent form is published for ${name}`
  const overviewText = `${match.homeTeam.name} host ${match.awayTeam.name}${venueLabel ? ` at ${venueLabel}` : ''} in the ${match.league.name}. ${formSentence(match.homeTeam.name, homeFormStats)}. ${formSentence(match.awayTeam.name, awayFormStats)}. Our model rates ${pick ? `${pick.label} at ${pick.confidence}%` : 'this match as too close to call'}.`
  const keyFacts = [
    `${formSentence(match.homeTeam.name, homeFormStats)}.`,
    `${formSentence(match.awayTeam.name, awayFormStats)}.`,
    h2hGames.length
      ? `${match.homeTeam.name} lead the recent meetings ${h2hHomeWins}-${h2hAwayWins} (${h2hDraws} drawn).`
      : 'No recent head-to-head record for this fixture.',
  ]
  const tabTriggerClass = 'h-full !flex-auto shrink-0 whitespace-nowrap rounded-md px-2.5 py-0 text-[11px] font-bold text-white/80 transition data-[state=active]:bg-white data-[state=active]:text-[#0b2a5c] data-[state=active]:shadow sm:px-3 md:text-xs'
  const tipAnalysis = pick
    ? `${pick.label} is the strongest value in the ${pick.market} market at ${pick.price.toFixed(2)} (${pick.confidence}% model confidence). ${formSentence(match.homeTeam.name, homeFormStats)}; ${formSentence(match.awayTeam.name, awayFormStats).toLowerCase()}.`
    : 'Our model has no clear edge on this match. Check the odds and tips tabs before you bet.'

  return (
    <div className="light-scope flex min-h-0 flex-1 bg-[#eef4ff]">
      {/* LEFT SIDEBAR — Lineups (lg+) */}
      <aside className="hidden">
        <div className="sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto p-3">
          <SidebarLineupsPanel
            lineups={lineups}
            match={match}
            sport={sport}
            hasLineups={!!data?.hasLineups}
          />
        </div>
      </aside>

      <div className="flex-1 min-w-0 overflow-hidden">
      <div className="px-3 py-2 pb-28 md:px-5 md:py-3 md:pb-8">
        {/* Back */}
        <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1 text-[11px] font-semibold text-slate-500">
          <Link href="/" className="hover:text-[#1d4ed8]">Home</Link>
          <ChevronRight className="h-3 w-3 text-slate-300" />
          <Link href="/matches" className="hover:text-[#1d4ed8]">Matches</Link>
          <ChevronRight className="h-3 w-3 text-slate-300" />
          <Link
            href={match.league.slug ? `/competitions/${match.league.slug}` : '/competitions'}
            className="max-w-[45vw] truncate hover:text-[#1d4ed8]"
          >
            {leagueDisplayName(match.league.name)}
          </Link>
          <ChevronRight className="h-3 w-3 text-slate-300" />
          <span className="max-w-[45vw] truncate text-[#0b1e46]">
            {match.homeTeam.name.trim()} vs {match.awayTeam.name.trim()}
          </span>
        </nav>

        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">

        {/* ─── Match hero (stadium banner) ─── */}
        <div className="mb-3">
          <MatchHero
            homeName={match.homeTeam.name.trim()}
            awayName={match.awayTeam.name.trim()}
            homeLogo={match.homeTeam.logo}
            awayLogo={match.awayTeam.logo}
            homeForm={match.homeTeam.form}
            awayForm={match.awayTeam.form}
            leagueName={match.league.name}
            kickoffDate={formatDate(match.kickoffTime, timezone)}
            kickoffTime={formatTime(match.kickoffTime, timezone)}
            venue={venueLabel}
            homePosition={ordinal(homeStanding?.position)}
            homePoints={homeStanding?.points}
            awayPosition={ordinal(awayStanding?.position)}
            awayPoints={awayStanding?.points}
            isLive={!!isLive}
            isFinished={isFinished}
            homeScore={match.homeScore}
            awayScore={match.awayScore}
            liveLabel={liveLabel}
          />
        </div>

        {/* ─── SPORT-SPECIFIC SCORE BREAKDOWN ───
            Quarter / inning / set / round grids. Only renders when ESPN
            actually returned linescores (i.e. live or finished games). For
            soccer we skip — there are no meaningful periods beyond HT/FT
            which the hero already shows. */}
        {segmentBreakdown && sport !== 'soccer' && segmentBreakdown.labels.length > 0 && (
          <div className="mb-4">
            <SegmentBreakdownGrid
              data={segmentBreakdown}
              homeName={match.homeTeam.name}
              awayName={match.awayTeam.name}
              homeLogo={match.homeTeam.logo}
              awayLogo={match.awayTeam.logo}
            />
          </div>
        )}

        {/* ─── TABS — 5 tabs: Tips | Match | Analysis | Table | News ─── */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList id="match-tabs" className="mb-3 flex h-10 w-full items-center justify-start gap-0.5 overflow-x-auto rounded-lg bg-[linear-gradient(90deg,#0d2a5c_0%,#14397e_100%)] p-1 shadow-sm [scrollbar-width:none] sm:h-11 [&::-webkit-scrollbar]:hidden">
            <TabsTrigger value="overview" className={tabTriggerClass}>
              <BarChart3 className="mr-1 hidden h-3.5 w-3.5 sm:inline" />
              Match Analysis
            </TabsTrigger>
            <TabsTrigger value="stats" className={tabTriggerClass}>
              <PieChart className="mr-1 hidden h-3.5 w-3.5 sm:inline" />
              Statistics
            </TabsTrigger>
            <TabsTrigger value="h2h" className={tabTriggerClass}>
              <Users className="mr-1 hidden h-3.5 w-3.5 sm:inline" />
              Head to Head
            </TabsTrigger>
            <TabsTrigger value="standings" className={tabTriggerClass}>
              <Scale className="mr-1 hidden h-3.5 w-3.5 sm:inline" />
              Standings
            </TabsTrigger>
            <TabsTrigger value="form" className={tabTriggerClass}>
              <TrendingUp className="mr-1 hidden h-3.5 w-3.5 sm:inline" />
              Team Form
            </TabsTrigger>
            <TabsTrigger value="odds" className={tabTriggerClass}>
              <Activity className="mr-1 hidden h-3.5 w-3.5 sm:inline" />
              Odds
            </TabsTrigger>
            <TabsTrigger value="lineups" className={tabTriggerClass}>
              <Shirt className="mr-1 hidden h-3.5 w-3.5 sm:inline" />
              Lineups
            </TabsTrigger>
            <TabsTrigger value="tips" className={tabTriggerClass}>
              <Lightbulb className="mr-1 hidden h-3.5 w-3.5 sm:inline" />
              Betting Tips
            </TabsTrigger>
            <TabsTrigger value="news" className={tabTriggerClass}>
              <Newspaper className="mr-1 hidden h-3.5 w-3.5 sm:inline" />
              News
            </TabsTrigger>
          </TabsList>

          {/* ══ OVERVIEW ══ */}
          <TabsContent value="overview" className="mt-0 space-y-4">
            <MatchAnalysisGrid
              homeName={match.homeTeam.name.trim()}
              awayName={match.awayTeam.name.trim()}
              homeLogo={match.homeTeam.logo}
              awayLogo={match.awayTeam.logo}
              homeForm={match.homeTeam.form}
              awayForm={match.awayTeam.form}
              leagueName={match.league.name}
              dateLabel={formatDate(match.kickoffTime, timezone)}
              timeLabel={formatTime(match.kickoffTime, timezone)}
              venue={venueLabel}
              tv={match.broadcasts?.length ? match.broadcasts.join(', ') : undefined}
              overview={overviewText}
              keyFacts={keyFacts}
              stats={statRows}
              h2h={{ homeWins: h2hHomeWins, draws: h2hDraws, awayWins: h2hAwayWins, lastLabel: lastMeetingLabel }}
              tip={{
                label: pick?.label || 'No clear pick',
                price: pick?.price || 0,
                confidence: pick?.confidence || 0,
                analysis: tipAnalysis,
              }}
            />

        {/* ─── "ADD TIP" CTA — matches the site card style, hidden when finished ─── */}
        {!(isFinished || isPostponed) && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#c7d9f8] bg-white px-3 py-2.5 shadow-sm">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#eaf1fe]">
                <Star className="h-3.5 w-3.5 text-[#1d4ed8]" />
              </span>
              <div className="min-w-0">
                <p className="text-[12px] font-bold leading-tight text-[#0b1e46]">
                  {tips.length > 0
                    ? `${tips.length} tipster${tips.length === 1 ? '' : 's'} already posted`
                    : 'No tips yet — be the first to post'}
                </p>
                <p className="text-[10px] leading-tight text-slate-500">
                  Pick a market and post your prediction with the bookmaker price.
                </p>
              </div>
              {tips.length > 0 && (
                <div className="ml-1 hidden items-center sm:flex">
                  {tips.slice(0, 4).map((t, i) => (
                    <Avatar
                      key={t.id}
                      className={cn(
                        'h-6 w-6 border-2 border-white',
                        i > 0 && '-ml-2',
                      )}
                    >
                      {t.tipster.avatar && <AvatarImage src={t.tipster.avatar} alt={t.tipster.displayName} />}
                      <AvatarFallback className="bg-[#eaf1fe] text-[9px] font-bold text-[#1d4ed8]">
                        {t.tipster.displayName.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  ))}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {tips.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-[11px] font-semibold text-[#1d4ed8] hover:bg-[#eaf1fe]"
                  onClick={() => setActiveTab('tips')}
                >
                  View tips
                  <ChevronRight className="h-3 w-3" />
                </Button>
              )}
              <Button
                size="sm"
                className="h-7 gap-1 bg-[#1d4ed8] px-2.5 text-[11px] font-bold text-white hover:bg-[#1a45c0]"
                onClick={() => setTipModalOpen(true)}
              >
                <Star className="h-3 w-3" />
                Add Tip
              </Button>
            </div>
          </div>
        )}


            {/* Fan poll: who will win? (works for logged-in & guest users) */}
            <WinnerVote
              matchId={match.id}
              homeName={match.homeTeam.name}
              awayName={match.awayTeam.name}
              homeLogo={match.homeTeam.logo}
              awayLogo={match.awayTeam.logo}
              allowDraw={!NO_DRAW_SPORTS.has(sport)}
              matchStatus={match.status}
              kickoffTime={match.kickoffTime}
            />

            {/* Match Facts — trends from form + H2H (like OddsPortal Match Facts) */}
            <MatchFacts
              homeTeam={match.homeTeam}
              awayTeam={match.awayTeam}
              h2h={data.h2h as unknown as Parameters<typeof MatchFacts>[0]['h2h']}
            />

            {/* AI Multi-Market Predictions */}
            <AIMultiMarket
              matchId={id}
              homeTeam={match.homeTeam.name}
              awayTeam={match.awayTeam.name}
              sportSlug={sport}
              odds={match.odds || null}
              homeForm={match.homeTeam.form}
              awayForm={match.awayTeam.form}
              h2h={data.h2h}
              markets={match.markets || null}
              homeScore={match.homeScore}
              awayScore={match.awayScore}
              status={match.status}
              lineups={data.lineups ? {
                home: { starters: data.lineups.home?.starting?.length || 0, injuries: 0 },
                away: { starters: data.lineups.away?.starting?.length || 0, injuries: 0 },
              } : null}
            />

            {/* Tips Preview — same card style as the rest of the match page */}
            {tips.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-[#c7d9f8] bg-white shadow-sm">
                <div className="flex items-center justify-between gap-2 bg-[linear-gradient(100deg,#0b2450_0%,#123a86_100%)] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/15">
                      <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                    </span>
                    <p className="truncate text-[12px] font-extrabold uppercase tracking-wide text-white">
                      Expert Tips
                    </p>
                    <span className="shrink-0 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold text-[#0b2450]">
                      {tips.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('tips')}
                    className="flex shrink-0 items-center gap-0.5 rounded-full bg-white/15 px-2 py-1 text-[10px] font-bold text-white transition hover:bg-white/25"
                  >
                    View all
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="space-y-1.5 p-2.5">
                  {tips.slice(0, 3).map((tip, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-[#f6f9ff] px-2.5 py-2"
                    >
                      <Avatar className="h-8 w-8 shrink-0 border border-white shadow-sm">
                        <AvatarImage src={tip.tipster.avatar} alt={tip.tipster.displayName} />
                        <AvatarFallback className="bg-[#eaf1fe] text-[10px] font-bold text-[#1d4ed8]">
                          {tip.tipster.displayName.slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-[11.5px] font-bold leading-tight text-[#0b1e46]">
                            {tip.tipster.displayName}
                          </span>
                          {tip.tipster.isPremium && (
                            <span className="shrink-0 rounded bg-amber-400 px-1 py-px text-[8.5px] font-extrabold text-[#0b2450]">
                              PRO
                            </span>
                          )}
                          <span className="shrink-0 text-[9.5px] font-semibold text-slate-400">
                            {tip.tipster.winRate}% win
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span className="min-w-0 truncate text-[12px] font-bold text-[#0b2450]">
                            {tip.prediction}
                          </span>
                          <span className="shrink-0 rounded bg-[#eaf1fe] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-[#1d4ed8]">
                            @ {tip.odds.toFixed(2)}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[13px] font-black leading-none text-[#16a34a]">
                          {tip.confidence}%
                        </p>
                        <p className="text-[9px] font-semibold text-slate-400">confidence</p>
                      </div>
                    </div>
                  ))}
                  {tips.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('tips')}
                      className="w-full rounded-lg border border-dashed border-[#c7d9f8] py-1.5 text-[10.5px] font-bold text-[#1d4ed8] transition hover:bg-[#f2f7ff]"
                    >
                      +{tips.length - 3} more tips
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Match Events — full timeline inline in Match tab */}
            {matchEvents.length > 0 && (
              <Card className="overflow-hidden">
                <div className="flex items-center gap-2 px-4 pt-4 pb-2 border-b border-border/40">
                  <Zap className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-bold flex-1">Match Events</h3>
                  {isLive && <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />}
                </div>
                <CardContent className="px-4 pb-4 pt-3">
                  <div className="mb-2 grid grid-cols-3 text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">
                    <span className="text-right">{match.homeTeam.name}</span>
                    <span className="text-center">Min</span>
                    <span>{match.awayTeam.name}</span>
                  </div>
                  <EventsTimeline
                    events={matchEvents}
                    homeName={match.homeTeam.name}
                    awayName={match.awayTeam.name}
                  />
                </CardContent>
              </Card>
            )}

            {/* Top Performers */}
            {leaders.length > 0 && (
              <Card>
                <CardContent className="p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
                    <Award className="h-4 w-4 text-amber-500" />Top Performers
                  </h3>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {leaders.slice(0, 6).map((l, i) => {
                      const Wrapper: React.ElementType = l.athleteId ? Link : 'div'
                      const wrapperProps = l.athleteId
                        ? { href: playerHref(l.athlete, l.athleteId) }
                        : {}
                      return (
                        <Wrapper
                          key={i}
                          {...(wrapperProps as Record<string, unknown>)}
                          className={cn(
                            'group flex items-center gap-3 rounded-xl border border-border/40 bg-muted/30 p-3 transition-colors',
                            l.athleteId && 'hover:border-primary/40 hover:bg-primary/5 cursor-pointer',
                          )}
                        >
                          <PlayerAvatar
                            id={l.athleteId}
                            name={l.athlete}
                            headshot={l.headshot}
                            size="md"
                            ring="border"
                            noLink
                          />
                          <div className="min-w-0 flex-1">
                            <p className={cn(
                              'truncate text-sm font-semibold',
                              l.athleteId && 'group-hover:text-primary',
                            )}>{l.athlete}</p>
                            <p className="truncate text-xs text-muted-foreground">{l.category}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-bold text-primary">{l.value}</p>
                          </div>
                        </Wrapper>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Form */}
            <Card>
              <CardContent className="p-4">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-bold">
                  <TrendingUp className="h-4 w-4 text-primary" />Recent Form
                </h3>
                <div className="grid grid-cols-2 gap-6">
                  {[
                    { team: match.homeTeam, label: 'Home' },
                    { team: match.awayTeam, label: 'Away' },
                  ].map(({ team, label }) => {
                    const teamLink = team.espnTeamId ? teamHref(team.name, team.espnTeamId, (team as { sportTag?: string }).sportTag) : null
                    const TeamWrapper: React.ElementType = teamLink ? Link : 'div'
                    const wrapperProps = teamLink ? { href: teamLink } : {}
                    return (
                      <div key={label}>
                        <TeamWrapper
                          {...(wrapperProps as Record<string, unknown>)}
                          className={cn(
                            'mb-2 flex items-center gap-2 rounded-lg -mx-1 px-1 py-0.5 transition-colors',
                            teamLink && 'hover:bg-muted/50 cursor-pointer group',
                          )}
                        >
                          <TeamLogo teamName={team.name} logoUrl={team.logo} size="sm" />
                          <span className={cn(
                            'truncate text-sm font-semibold',
                            teamLink && 'group-hover:text-primary group-hover:underline underline-offset-2',
                          )}>{team.name}</span>
                          {team.record && (
                            <span className="ml-auto text-[10px] font-mono text-muted-foreground shrink-0">{team.record}</span>
                          )}
                        </TeamWrapper>
                        {team.form ? (
                          <div className="flex flex-wrap gap-1">
                            {team.form.split('').map((r, i) => <FormBadge key={i} result={r} />)}
                          </div>
                        ) : <p className="text-xs text-muted-foreground">No form data</p>}
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>

            {/* H2H quick */}
            {h2h && h2h.length > 0 && (
              <Card>
                <CardContent className="p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-sm font-bold">
                      <Users className="h-4 w-4 text-primary" />Head to Head
                    </h3>
                    <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => setActiveTab('h2h')}>View all</Button>
                  </div>
                  <div className="space-y-2">
                    {h2h.slice(0, 3).map((g, i) => (
                      <H2HRow key={i} game={g} timezone={timezone} />
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Upcoming matches in this league */}
            {match.league?.name && (
              <UpcomingMatchesPanel
                leagueName={match.league.name}
                excludeMatchId={match.id}
              />
            )}

            {/* News */}
            {news.length > 0 && (
              <Card>
                <CardContent className="p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-sm font-bold">
                      <Newspaper className="h-4 w-4 text-primary" />Latest News
                    </h3>
                    <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => setActiveTab('news')}>View all</Button>
                  </div>
                  <div className="space-y-2">
                    {news.slice(0, 2).map((n, i) => <NewsRow key={i} item={n} />)}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* ══ TIPS ══ */}
          <TabsContent value="form" className="mt-0 space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              {[
                { team: match.homeTeam, label: 'Home', tone: 'from-[#b91c1c] to-[#ef4444]', standing: homeStanding },
                { team: match.awayTeam, label: 'Away', tone: 'from-[#1d4ed8] to-[#3b82f6]', standing: awayStanding },
              ].map(({ team, label, tone, standing }) => {
                const results = (team.form || '').replace(/[^WwDdLl]/g, '').slice(-5).toUpperCase().split('')
                const wins = results.filter(r => r === 'W').length
                const draws = results.filter(r => r === 'D').length
                const losses = results.filter(r => r === 'L').length
                return (
                  <div key={label} className="overflow-hidden rounded-xl border border-[#c7d9f8] bg-white shadow-sm">
                    <div className={cn('flex items-center gap-2 bg-gradient-to-r px-3 py-2.5 text-white', tone)}>
                      <TeamLogo teamName={team.name} logoUrl={team.logo} size="sm" />
                      <span className="truncate text-sm font-bold">{team.name}</span>
                      <span className="ml-auto text-[10px] font-semibold uppercase text-white/80">{label}</span>
                    </div>
                    <div className="space-y-2 p-3">
                      <div className="flex flex-wrap items-center gap-1">
                        {results.length ? results.map((r, i) => (
                          <span key={i} className={cn(
                            'flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white',
                            r === 'W' ? 'bg-emerald-500' : r === 'D' ? 'bg-amber-500' : 'bg-rose-500',
                          )}>{r}</span>
                        )) : <span className="text-[11px] text-slate-400">No form data</span>}
                      </div>
                      {results.length > 0 ? (
                        <p className="text-[12px] text-slate-600">
                          Last {results.length}: <strong className="text-[#0b1e46]">{wins}W</strong> · {draws}D · {losses}L
                        </p>
                      ) : (
                        <p className="text-[12px] text-slate-500">
                          No recent results published for this competition.
                        </p>
                      )}
                      {standing && (
                        <p className="text-[12px] text-slate-600">
                          Position {ordinal(standing.position) || '-'} · {standing.points} pts from {standing.played} games
                        </p>
                      )}
                      {team.record && <p className="text-[11px] text-slate-500">Record: {team.record}</p>}
                    </div>
                  </div>
                )
              })}
            </div>

            {h2hGames.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-[#c7d9f8] bg-white shadow-sm">
                <div className="bg-[linear-gradient(90deg,#0d2a5c_0%,#1b4f9c_100%)] px-3 py-2.5 text-sm font-bold text-white">
                  Recent meetings
                </div>
                <ul className="divide-y divide-[#eef3fd]">
                  {h2hGames.slice(0, 5).map((game, i) => (
                    <li key={i} className="flex items-center gap-2 px-3 py-2 text-[12px]">
                      <span className="w-14 shrink-0 text-[10px] text-slate-400">
                        {game.date ? new Date(game.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : ''}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-right font-semibold text-[#0b1e46]">{game.home.name}</span>
                      <span className="shrink-0 rounded bg-[#eaf1fe] px-2 py-0.5 font-mono font-bold text-[#1d4ed8]">
                        {game.home.score ?? 0} - {game.away.score ?? 0}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-semibold text-[#0b1e46]">{game.away.name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </TabsContent>

          <TabsContent value="tips" id="tips" className="mt-0 space-y-4">
            {/* Top "Add a Tip" CTA inside the Tips tab — hidden for finished matches */}
            {!(isFinished || isPostponed) ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold leading-tight">Got a strong read on this game?</p>
                  <p className="text-[11px] text-muted-foreground leading-tight mt-0.5">
                    Pick a market, post your prediction with the real odds, share with the community.
                  </p>
                </div>
                <Button
                  size="sm"
                  className="h-8 gap-1.5 bg-amber-500 text-amber-950 hover:bg-amber-400 font-bold shrink-0"
                  onClick={() => setTipModalOpen(true)}
                >
                  <Star className="h-3.5 w-3.5" />
                  Add Tip
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                This match has finished. Tips posted before kick-off are shown below.
              </div>
            )}

            {/* Tips Header Stats */}
            {tips.length > 0 && (
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-border/40 bg-card p-3 text-center">
                  <div className="text-2xl font-black text-foreground">{tips.length}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">Total Tips</div>
                </div>
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-center">
                  <div className="text-2xl font-black text-emerald-500">
                    {Math.round(tips.reduce((s, t) => s + t.confidence, 0) / tips.length)}%
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">Avg Confidence</div>
                </div>
                <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-center">
                  <div className="text-2xl font-black text-amber-500">
                    {(tips.reduce((s, t) => s + t.odds, 0) / tips.length).toFixed(2)}
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">Avg Odds</div>
                </div>
              </div>
            )}

            {/* Tips List */}
            {tips.length > 0 ? (
              <div className="space-y-3">
                {tips.map((tip) => (
                  <TipCard key={tip.id} tip={tip} />
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="py-16 text-center">
                  <Star className="h-12 w-12 mx-auto mb-3 text-amber-400/30" />
                  <p className="font-semibold text-lg">No tips yet for this match</p>
                  <p className="text-sm mt-1 text-muted-foreground">
                    {isAuthenticated ? "Be the first tipster — use the form below." : "Sign in to be the first tipster on this match."}
                  </p>
                  {!isAuthenticated && !authLoading && (
                    <Button className="mt-5" onClick={() => openAuthModal('login')}>
                      Sign in to add a tip
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Recently posted toast */}
            {tipSubmitted && (
              <Card className="border-emerald-500/40 bg-emerald-500/5">
                <CardContent className="p-4 flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-foreground text-sm">Tip posted!</p>
                    <p className="text-xs text-muted-foreground">
                      {tipSubmitted.label} @ <span className="font-mono font-bold text-emerald-500">{tipSubmitted.odds.toFixed(2)}</span>
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => { setTipSubmitted(null); setTipModalOpen(true) }}>Add another</Button>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* ══ EVENTS ══ */}
          <TabsContent value="events" className="mt-0">
            <Card>
              <CardContent className="p-4">
                <div className="mb-3 grid grid-cols-3 text-xs uppercase tracking-wide text-muted-foreground font-semibold">
                  <span className="text-right">{match.homeTeam.name}</span>
                  <span className="text-center">Min</span>
                  <span>{match.awayTeam.name}</span>
                </div>
                <EventsTimeline events={matchEvents} homeName={match.homeTeam.name} awayName={match.awayTeam.name} />
              </CardContent>
            </Card>
          </TabsContent>

          {/* ══ STATS ══ */}
          <TabsContent value="stats" className="mt-0 space-y-4">
            <TeamStatsTab
              teamStats={teamStats}
              homeName={match.homeTeam.name}
              awayName={match.awayTeam.name}
              homeLogo={match.homeTeam.logo}
              awayLogo={match.awayTeam.logo}
              homeTeamId={match.homeTeam.espnTeamId}
              awayTeamId={match.awayTeam.espnTeamId}
              homeForm={match.homeTeam.form}
              awayForm={match.awayTeam.form}
              sportTag={(match.homeTeam as { sportTag?: string }).sportTag}
              isLive={isLive}
              isFinished={isFinished}
            />
            {/* H2H merged into Analysis tab */}
            {h2h && h2h.length > 0 && (
              <div className="space-y-3">
                <Card>
                  <CardContent className="p-4">
                    <h3 className="mb-3 text-sm font-bold flex items-center gap-2">
                      <Users className="h-4 w-4 text-primary" />Head to Head — Last {h2h.length} meetings
                    </h3>
                    <H2HSummaryBar games={h2h} homeName={match.homeTeam.name} />
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="space-y-2">
                      {h2h.map((g, i) => <H2HRow key={i} game={g} timezone={timezone} homeName={match.homeTeam.name} />)}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>

          {/* ══ ODDS ══ */}
          <TabsContent value="odds" className="mt-0 space-y-3">
            {/* Summary odds card — compact */}
            {match.odds && (
              <Card className="overflow-hidden">
                <div className="flex items-center gap-2 border-b border-border/50 px-3 py-2">
                  <TrendingUp className="h-3.5 w-3.5 text-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wide">Match Result (1X2)</h3>
                  {match.oddsIsComputed && (
                    <Badge variant="outline" className="text-[9px] ml-auto">Estimated</Badge>
                  )}
                </div>
                <CardContent className="p-2.5 space-y-2">
                  <div className={cn('grid gap-1.5', match.odds.draw !== undefined ? 'grid-cols-3' : 'grid-cols-2')}>
                    <OddsCardLarge label="1 Home" sublabel={match.homeTeam.name} value={match.odds.home} />
                    {match.odds.draw !== undefined
                      ? <OddsCardLarge label="X Draw" sublabel="Draw" value={match.odds.draw} highlight />
                      : null}
                    <OddsCardLarge label="2 Away" sublabel={match.awayTeam.name} value={match.odds.away} />
                  </div>
                  <div>
                    <OddsProbBar home={match.odds.home} draw={match.odds.draw} away={match.odds.away} />
                    <div className="flex justify-between mt-1 text-[9px] text-muted-foreground">
                      <span className="truncate max-w-[35%]">{match.homeTeam.name}</span>
                      {match.odds.draw !== undefined && <span>Draw</span>}
                      <span className="truncate max-w-[35%] text-right">{match.awayTeam.name}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Bookmaker odds comparison — hidden for finished matches */}
            <SgoOddsPanel
              matchId={match.id}
              homeTeam={match.homeTeam.name}
              awayTeam={match.awayTeam.name}
              hasDraw={!NO_DRAW_SPORTS.has(sport)}
              matchStatus={match.status}
            />

            {/* Spreads / Totals */}
            {bookmakerOdds.some(o => o.spread || o.total) && (
              <div className="grid gap-2 sm:grid-cols-2">
                {bookmakerOdds.some(o => o.spread) && (
                  <Card>
                    <CardContent className="p-2.5 space-y-1.5">
                      <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/80 flex items-center gap-1">
                        <Target className="h-3 w-3" />Handicap / Spread
                      </p>
                      <div className="space-y-1">
                        {bookmakerOdds.filter(o => o.spread).map((o, i) => (
                          <div key={i} className="flex items-center justify-between rounded-md bg-muted/40 border border-border/50 px-2 py-1.5">
                            <span className="text-[10px] text-muted-foreground truncate">{o.bookmaker}</span>
                            <div className="flex gap-2 font-mono text-xs flex-none">
                              <span className="text-muted-foreground">{o.spread!.value > 0 ? '+' : ''}{o.spread!.value}</span>
                              <span className="font-bold text-primary">{o.spread!.homePrice.toFixed(2)}</span>
                              <span className="text-muted-foreground">/</span>
                              <span className="font-bold text-primary">{o.spread!.awayPrice.toFixed(2)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
                {bookmakerOdds.some(o => o.total) && (
                  <Card>
                    <CardContent className="p-2.5 space-y-1.5">
                      <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/80 flex items-center gap-1">
                        <BarChart3 className="h-3 w-3" />Over / Under
                      </p>
                      <div className="space-y-1">
                        {bookmakerOdds.filter(o => o.total).map((o, i) => (
                          <div key={i} className="flex items-center justify-between rounded-md bg-muted/40 border border-border/50 px-2 py-1.5">
                            <span className="text-[10px] text-muted-foreground truncate">{o.bookmaker} ({o.total!.value})</span>
                            <div className="flex gap-2 font-mono text-xs flex-none">
                              <span>O <span className="font-bold text-emerald-500">{o.total!.overPrice.toFixed(2)}</span></span>
                              <span>U <span className="font-bold text-rose-500">{o.total!.underPrice.toFixed(2)}</span></span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {/* All other markets — BTTS, Totals, Double Chance, Half-time, etc. */}
            {match.markets && match.markets.length > 0 && (
              <div className="grid gap-2 grid-cols-1 sm:grid-cols-2">
                {match.markets
                  .filter((m) => m.key !== 'h2h' && m.outcomes && m.outcomes.length > 0)
                  .map((mkt) => {
                    const cols = mkt.outcomes.length === 2 ? 'grid-cols-2'
                      : mkt.outcomes.length === 3 ? 'grid-cols-3'
                      : 'grid-cols-2'
                    return (
                      <Card key={mkt.key}>
                        <CardContent className="p-2.5 space-y-1.5">
                          <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/80 leading-none">
                            {mkt.name}
                          </p>
                          <div className={cn('grid gap-1', cols)}>
                            {mkt.outcomes.map((o, i) => {
                              const sel = !(isFinished || isPostponed) && isSelected(match.id, mkt.key, o.name)
                              return (
                                <div key={i} className="relative group">
                                  <button
                                    type="button"
                                    disabled={isFinished || isPostponed}
                                    onClick={isFinished ? undefined : () => addSelection({
                                      matchId: match.id,
                                      matchName: `${match.homeTeam.name} vs ${match.awayTeam.name}`,
                                      marketKey: mkt.key,
                                      marketName: mkt.name,
                                      outcomeName: o.name,
                                      price: o.price,
                                      matchSlug: matchToSlug(match.id, match.homeTeam.name, match.awayTeam.name),
                                    })}
                                    className={cn(
                                      'w-full flex items-center justify-between gap-1 rounded-md border px-1.5 py-1.5 transition-all',
                                      isFinished ? 'cursor-default opacity-60' : 'active:scale-95',
                                      sel
                                        ? 'bg-primary/10 border-primary text-primary'
                                        : 'bg-muted/40 border-border/50 hover:bg-muted/70 hover:border-primary/40'
                                    )}
                                  >
                                    <span className={cn('text-[9px] truncate leading-tight text-left min-w-0 flex-1', sel ? 'text-primary/70' : 'text-muted-foreground')}>
                                      {o.name}{o.point !== undefined ? ` ${o.point}` : ''}
                                    </span>
                                    <span className={cn('text-[13px] font-black tabular-nums flex-none', sel ? 'text-primary' : 'text-foreground')}>
                                      {o.price.toFixed(2)}
                                    </span>
                                  </button>
                                  {!(isFinished || isPostponed) && (
                                    <button
                                      type="button"
                                      title="Share as tip"
                                      onClick={() => openTipWithPrefill(mkt.key, { name: o.name, price: o.price })}
                                      className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-amber-500 text-amber-950 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-sm hover:bg-amber-400"
                                    >
                                      <Pencil className="h-2 w-2" />
                                    </button>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
              </div>
            )}

            {bookmakerOdds.length === 0 && !match.odds && (!match.markets || match.markets.length === 0) && (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  <TrendingUp className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="font-semibold">{isFinished ? 'Match has ended' : 'No odds available'}</p>
                  <p className="text-sm mt-1">{isFinished ? 'Odds are no longer available for this match.' : 'Odds will appear once published by bookmakers.'}</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* ══ LINEUPS ══ */}
          <TabsContent value="lineups" className="mt-0 space-y-4">
            {lineups && (lineups.home || lineups.away) ? (
              <>
                {/* Lineup status badge */}
                <div className="flex items-center gap-2">
                  <Badge className={cn(
                    "gap-1.5 px-3 py-1",
                    data?.hasLineups
                      ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
                      : "bg-amber-500/15 text-amber-600 border-amber-500/30"
                  )}>
                    {data?.hasLineups ? (
                      <><CheckCircle2 className="h-3 w-3" />Confirmed Lineup</>
                    ) : (
                      <><AlertTriangle className="h-3 w-3" />Predicted Lineup — Official lineup not yet announced</>
                    )}
                  </Badge>
                </div>

                {/* Formation Pitch — only meaningful for football/soccer
                    where players occupy formation positions on a pitch. For
                    other sports (basketball, baseball, hockey, american
                    football, etc.) the squad list is the right primary view
                    and the pitch graphic is misleading. */}
                {(sport === 'soccer' || sport === 'football' || sport === 'rugby') && (
                  <Card className="overflow-hidden">
                    <div className="px-4 pt-4 pb-3 border-b border-border/50">
                      <h3 className="flex items-center gap-2 text-sm font-bold">
                        <Shirt className="h-4 w-4 text-primary" />
                        {data?.hasLineups ? 'Confirmed Formation' : 'Predicted Formation'}
                        {lineups.home?.formation && <span className="text-muted-foreground font-normal text-xs">({match.homeTeam.name}: {lineups.home.formation})</span>}
                        {lineups.away?.formation && <span className="text-muted-foreground font-normal text-xs">({match.awayTeam.name}: {lineups.away.formation})</span>}
                      </h3>
                    </div>
                    <CardContent className="p-4">
                      <FormationPitch home={lineups.home} away={lineups.away} />
                    </CardContent>
                  </Card>
                )}

                {/* Squad lists — shown for every sport. */}
                <div className="grid gap-4 md:grid-cols-2">
                  {lineups.home && <RosterCard side="Home" roster={lineups.home} isConfirmed={!!data?.hasLineups} />}
                  {lineups.away && <RosterCard side="Away" roster={lineups.away} isConfirmed={!!data?.hasLineups} />}
                </div>
              </>
            ) : (
              <Card>
                <CardContent className="py-14 text-center text-muted-foreground">
                  <Shirt className="h-12 w-12 mx-auto mb-3 opacity-30" />
                  <p className="font-semibold text-base">Lineup not announced yet</p>
                  <p className="text-sm mt-1">Squad lists are usually confirmed 1 hour before kickoff.</p>
                  <Badge variant="outline" className="mt-3 text-amber-500 border-amber-500/30">
                    <AlertTriangle className="h-3 w-3 mr-1" />Expected 1h before kickoff
                  </Badge>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* ══ H2H ══ */}
          <TabsContent value="h2h" className="mt-0">
            {h2h && h2h.length > 0 ? (
              <div className="space-y-3">
                {/* Summary bar */}
                <Card>
                  <CardContent className="p-4">
                    <h3 className="mb-3 text-sm font-bold flex items-center gap-2">
                      <Users className="h-4 w-4 text-primary" />Head to Head — Last {h2h.length} meetings
                    </h3>
                    <H2HSummaryBar games={h2h} homeName={match.homeTeam.name} />
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="space-y-2">
                      {h2h.map((g, i) => <H2HRow key={i} game={g} timezone={timezone} homeName={match.homeTeam.name} />)}
                    </div>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card>
                <CardContent className="py-14 text-center text-muted-foreground">
                  <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
                  <p className="font-semibold">No previous meetings</p>
                  <p className="text-sm mt-1">No head-to-head history available.</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* ══ STANDINGS ══ */}
          <TabsContent value="standings" className="mt-0 space-y-4">
            {standings && standings.length > 0 ? (
              standings.map((g, i) => {
                const hasGoals = g.rows.some(r => r.goalsFor !== undefined)
                const totalRows = g.rows.length
                const knownL2 = match.league?.id ? ALL_LEAGUES.find(l => l.id === match.league.id) : null;
                const resolvedLeagueSlug2 = knownL2?.slug
                  || resolveLeagueSlug(match.homeTeam.leagueSlug || '')
                  || resolveLeagueSlug(match.league?.slug || '')
                  || (match.league?.name ? slugify(match.league.name) : null);
                const fullTableHref = resolvedLeagueSlug2
                  ? knownL2
                    ? `/leagues/${resolvedLeagueSlug2}`
                    : `/leagues/${resolvedLeagueSlug2}?sport=${match.sport?.slug || sport}`
                  : null
                return (
                  <Card key={i} className="overflow-hidden">
                    <div className="px-4 pt-4 pb-3 border-b border-border/50 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Trophy className="h-4 w-4 text-warning" />
                        <h3 className="text-sm font-bold">{g.header || 'League Table'}</h3>
                      </div>
                      {fullTableHref && (
                        <Link
                          href={fullTableHref}
                          className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
                        >
                          View full table <ChevronRight className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                    <CardContent className="p-4">
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b text-muted-foreground">
                              <th className="pb-2 pr-2 text-left font-medium">#</th>
                              <th className="pb-2 text-left font-medium">Team</th>
                              <th className="pb-2 text-center font-medium">P</th>
                              <th className="pb-2 text-center font-medium">W</th>
                              <th className="pb-2 text-center font-medium">D</th>
                              <th className="pb-2 text-center font-medium">L</th>
                              {hasGoals && <th className="pb-2 text-center font-medium">GF</th>}
                              {hasGoals && <th className="pb-2 text-center font-medium">GA</th>}
                              {hasGoals && <th className="pb-2 text-center font-medium">GD</th>}
                              <th className="pb-2 pl-2 text-center font-medium">Pts</th>
                            </tr>
                          </thead>
                          <tbody>
                            {g.rows.map((r, ri) => {
                              const position = r.position ?? ri + 1
                              const isCurrent = r.teamName === match.homeTeam.name || r.teamName === match.awayTeam.name
                              const isTop = position <= 4
                              const isBottom = position >= totalRows - 2
                              const gd = r.goalDifference
                              return (
                                <tr
                                  key={ri}
                                  className={cn(
                                    "border-b transition-colors hover:bg-muted/50",
                                    isTop && "bg-success/5",
                                    isBottom && "bg-destructive/5",
                                    isCurrent && "bg-primary/10 font-semibold",
                                  )}
                                >
                                  <td className="py-2 pr-2">
                                    <span
                                      className={cn(
                                        "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold",
                                        isTop && "bg-success text-success-foreground",
                                        isBottom && "bg-destructive text-destructive-foreground",
                                        !isTop && !isBottom && "text-muted-foreground",
                                      )}
                                    >
                                      {position}
                                    </span>
                                  </td>
                                  <td className="py-2">
                                    {r.teamId ? (
                                      <Link
                                        href={teamHref(r.teamName, r.teamId)}
                                        className="group flex items-center gap-2 hover:text-primary"
                                        onClick={e => e.stopPropagation()}
                                      >
                                        <TeamLogo teamName={r.teamName || ''} logoUrl={r.teamLogo} size="xs" />
                                        <span className={cn(
                                          "truncate font-medium group-hover:underline",
                                          isCurrent && "text-primary",
                                        )}>{r.teamName}</span>
                                      </Link>
                                    ) : (
                                      <div className="flex items-center gap-2">
                                        <TeamLogo teamName={r.teamName || ''} logoUrl={r.teamLogo} size="xs" />
                                        <span className={cn("truncate font-medium", isCurrent && "text-primary")}>
                                          {r.teamName}
                                        </span>
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 text-center">{r.played}</td>
                                  <td className="py-2 text-center text-success">{r.won}</td>
                                  <td className="py-2 text-center">{r.drawn}</td>
                                  <td className="py-2 text-center text-destructive">{r.lost}</td>
                                  {hasGoals && <td className="py-2 text-center">{r.goalsFor ?? '—'}</td>}
                                  {hasGoals && <td className="py-2 text-center">{r.goalsAgainst ?? '—'}</td>}
                                  {hasGoals && (
                                    <td className="py-2 text-center font-medium">
                                      {gd !== undefined ? (
                                        <span className={cn(
                                          gd > 0 && "text-success",
                                          gd < 0 && "text-destructive",
                                        )}>
                                          {gd > 0 ? `+${gd}` : gd}
                                        </span>
                                      ) : '—'}
                                    </td>
                                  )}
                                  <td className="py-2 pl-2 text-center font-bold">{r.points}</td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>
                )
              })
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#c7d9f8] bg-white shadow-sm">
                <div className="flex items-center gap-2 bg-[linear-gradient(90deg,#0d2a5c_0%,#1b4f9c_100%)] px-3 py-2.5 text-white">
                  <Trophy className="h-4 w-4" />
                  <h2 className="text-sm font-bold">League Table</h2>
                </div>
                <div className="px-4 py-10 text-center">
                  <Trophy className="mx-auto mb-3 h-10 w-10 text-[#c7d9f8]" />
                  <p className="text-sm font-semibold text-[#0b1e46]">
                    No league table for {match.league.name}
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-[12px] leading-relaxed text-slate-500">
                    Cup ties, international fixtures and some smaller competitions have no league
                    table. Use the Head to Head tab to compare the two teams instead.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <Button size="sm" variant="outline" className="h-8" onClick={() => setActiveTab('h2h')}>
                      <Users className="mr-1 h-3.5 w-3.5" />
                      Head to Head
                    </Button>
                    <Button asChild size="sm" variant="outline" className="h-8">
                      <Link href={match.league.slug ? `/competitions/${match.league.slug}` : '/competitions'}>
                        Competition page
                        <ChevronRight className="ml-1 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </TabsContent>

          {/* ══ NEWS ══ */}
          <TabsContent value="news" className="mt-0">
            <Card>
              <CardContent className="p-4">
                {news.length > 0 ? (
                  <div className="space-y-3">
                    {news.map((n, i) => <NewsRow key={i} item={n} />)}
                  </div>
                ) : (
                  <div className="py-14 text-center text-muted-foreground">
                    <Newspaper className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p className="font-semibold">No verified coverage yet</p>
                    <p className="text-sm mt-1">No articles about either team or this competition are available.</p>
                    <Link href="/news" className="mt-3 inline-flex text-sm font-medium text-primary hover:underline">
                      Browse the latest sports news
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
          </div>

          {/* ─── RIGHT RAIL (xl+) ─── */}
          <aside className="hidden xl:block">
            <div className="sticky top-4 space-y-4">
              {!isLive && !isFinished && !isPostponed && (
                <PreMatchRailCard
                  kickoffTime={String(match.kickoffTime)}
                  timezone={timezone}
                  leagueName={leagueDisplayName(match.league.name)}
                  leagueId={(match.league as { id?: number }).id}
                  leagueSlug={match.league.slug}
                  homeName={match.homeTeam.name.trim()}
                  awayName={match.awayTeam.name.trim()}
                  homeLogo={match.homeTeam.logo}
                  awayLogo={match.awayTeam.logo}
                  homeForm={match.homeTeam.form}
                  awayForm={match.awayTeam.form}
                  homePosition={ordinal(homeStanding?.position)}
                  awayPosition={ordinal(awayStanding?.position)}
                  h2h={{
                    games: h2hGames.length,
                    homeWins: h2hHomeWins,
                    draws: h2hDraws,
                    awayWins: h2hAwayWins,
                  }}
                  venue={venueLabel}
                  tv={match.broadcasts?.length ? match.broadcasts.join(', ') : undefined}
                  keyFacts={keyFacts}
                />
              )}
              {pick && (
                <MatchPredictionCard
                  label={pick.label}
                  price={pick.price}
                  confidence={pick.confidence}
                  market={pick.market}
                  href="#tips"
                />
              )}
              <MatchInfoRail
                match={match!}
                isFinished={isFinished}
                isPostponed={isPostponed}
                openTipWithPrefill={openTipWithPrefill}
              />
              <QuickLinksCard />
            </div>
          </aside>
        </div>

        {/* ─── Add-Tip MODAL — opened from any "Add a Tip" button on this page.
            Sign-in prompt is at the TOP so logged-out users never miss it. ─── */}
        <Dialog open={tipModalOpen} onOpenChange={(open) => { setTipModalOpen(open); if (!open) setTipPrefill(null) }}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {tipPrefill ? `Tip: ${tipPrefill.outcome.name} @ ${tipPrefill.outcome.price.toFixed(2)}` : 'Add your tip'}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {match.homeTeam.name} vs {match.awayTeam.name}
                {tipPrefill ? ' — market pre-filled from your selection below.' : ' — pick a market and post your prediction.'}
              </DialogDescription>
            </DialogHeader>

            {!isAuthenticated ? (
              <div className="space-y-3">
                <div className="rounded-lg border-2 border-dashed border-amber-500/40 bg-amber-500/5 p-4 text-center">
                  <Star className="mx-auto h-8 w-8 fill-amber-400/30 text-amber-400 mb-2" />
                  <p className="font-bold text-sm">Sign in to share your tip</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Track your record, build a following, climb the leaderboard.
                  </p>
                  <div className="mt-3 flex gap-2 justify-center">
                    <Button size="sm" variant="outline" onClick={() => { setTipModalOpen(false); openAuthModal('login') }}>
                      Sign in
                    </Button>
                    <Button size="sm" onClick={() => { setTipModalOpen(false); openAuthModal('register') }}>
                      Create account
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <AddTipForm
                key={tipPrefill ? `${tipPrefill.marketKey}:${tipPrefill.outcome.name}` : 'default'}
                matchId={match.id}
                homeTeam={match.homeTeam.name}
                awayTeam={match.awayTeam.name}
                sport={match.sport?.slug}
                odds={match.odds}
                markets={match.markets}
                isPremiumUser={user?.role === 'admin' || user?.role === 'tipster'}
                initialMarketKey={tipPrefill?.marketKey}
                initialOutcome={tipPrefill?.outcome}
                onSubmit={async (formData) => {
                  try {
                    const res = await fetch(`/api/matches/${encodeURIComponent(match.id)}/tips`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        ...formData,
                        homeTeam: match.homeTeam.name,
                        awayTeam: match.awayTeam.name,
                      }),
                    })
                    if (res.ok) {
                      setTipSubmitted({ label: formData.predictionLabel, odds: formData.odds })
                      setTipModalOpen(false)
                      setTipPrefill(null)
                      setActiveTab('tips')
                    }
                  } catch (err) {
                    console.error('Failed to post tip', err)
                  }
                }}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
      </div>
    </div>
  )
}

// ===== Upcoming matches in the same league =====

function UpcomingMatchesPanel({
  leagueName,
  excludeMatchId,
}: {
  leagueName: string
  excludeMatchId: string
}) {
  const { matches, isLoading } = useMatches()
  const timezone = getBrowserTimezone()
  const now = Date.now()

  const upcoming = (matches || [])
    .filter((m) =>
      m.id !== excludeMatchId &&
      (m.league?.name === leagueName || (m as { league?: { name?: string } }).league?.name === leagueName) &&
      new Date(m.kickoffTime).getTime() > now &&
      m.status !== 'finished' && m.status !== 'live'
    )
    .sort((a, b) => new Date(a.kickoffTime).getTime() - new Date(b.kickoffTime).getTime())
    .slice(0, 5)

  if (isLoading || upcoming.length === 0) return null

  return (
    <div className="overflow-hidden rounded-xl border border-[#c7d9f8] bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 bg-[linear-gradient(100deg,#0b2450_0%,#123a86_100%)] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/15">
            <Calendar className="h-3.5 w-3.5 text-blue-200" />
          </span>
          <p className="min-w-0 truncate text-[12px] font-extrabold text-white">
            Upcoming in <span className="font-black">{leagueDisplayName(leagueName)}</span>
          </p>
        </div>
        <Link
          href="/matches"
          className="shrink-0 rounded-full bg-white/15 px-2 py-1 text-[10px] font-bold text-white transition hover:bg-white/25"
        >
          All matches
        </Link>
      </div>
      <div className="divide-y divide-slate-100">
        {upcoming.map((m) => {
          const mAny = m as unknown as {
            id: string
            homeTeam: { name: string; logo?: string }
            awayTeam: { name: string; logo?: string }
            kickoffTime: string
          }
          return (
            <Link
              key={mAny.id}
              href={`/matches/${matchToSlug(mAny.id, mAny.homeTeam.name, mAny.awayTeam.name)}`}
              className="flex items-center gap-2 px-2.5 py-2 transition-colors hover:bg-[#f6f9ff]"
            >
              <span className="flex w-11 shrink-0 flex-col items-center rounded-md bg-[#eef4ff] py-1">
                <span className="text-[8.5px] font-bold uppercase leading-none text-slate-500">
                  {getDayLabel(mAny.kickoffTime, timezone)}
                </span>
                <span className="mt-0.5 text-[11px] font-extrabold leading-none tabular-nums text-[#0b2450]">
                  {formatTime(mAny.kickoffTime, timezone)}
                </span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex min-w-0 items-center gap-1.5">
                  <TeamLogo teamName={mAny.homeTeam.name} logoUrl={mAny.homeTeam.logo} size="xs" />
                  <span className="truncate text-[11.5px] font-semibold text-[#0b1e46]">
                    {mAny.homeTeam.name}
                  </span>
                </span>
                <span className="flex min-w-0 items-center gap-1.5">
                  <TeamLogo teamName={mAny.awayTeam.name} logoUrl={mAny.awayTeam.logo} size="xs" />
                  <span className="truncate text-[11.5px] font-semibold text-[#0b1e46]">
                    {mAny.awayTeam.name}
                  </span>
                </span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
            </Link>
          )
        })}
      </div>
    </div>
  )
}

// ===== Betting Markets Section (used inside MatchInfoRail) =====

const MARKET_GROUP_ORDER = [
  // ── Universal ────────────────────────────────────────────────────────────────
  { key: 'totals',              label: 'Total Goals/Points' },
  { key: 'spreads',             label: 'Handicap / Spread' },
  // ── Basketball (NBA / WNBA / NCAA) ───────────────────────────────────────────
  { key: 'h2h_1h',              label: '1st Half - Moneyline' },
  { key: 'totals_1h',           label: '1st Half Total Points' },
  { key: 'totals_2h',           label: '2nd Half Total Points' },
  { key: 'totals_1q',           label: '1st Quarter Total' },
  { key: 'totals_2q',           label: '2nd Quarter Total' },
  { key: 'totals_3q',           label: '3rd Quarter Total' },
  { key: 'totals_4q',           label: '4th Quarter Total' },
  { key: 'h2h_1q',              label: '1st Quarter - Moneyline' },
  // ── Baseball (MLB) ───────────────────────────────────────────────────────────
  { key: 'h2h_f5',              label: 'First 5 Innings - Moneyline' },
  { key: 'totals_f5',           label: 'First 5 Innings Total' },
  // ── Ice Hockey (NHL) ─────────────────────────────────────────────────────────
  { key: 'h2h_regulation',      label: 'Regulation - 3-Way' },
  { key: 'totals_p1',           label: '1st Period Total' },
  { key: 'totals_p2',           label: '2nd Period Total' },
  { key: 'totals_p3',           label: '3rd Period Total' },
  // ── Soccer ───────────────────────────────────────────────────────────────────
  { key: 'totals_2_5',          label: 'Over/Under 2.5' },
  { key: 'btts',                label: 'Both Teams to Score' },
  { key: 'double_chance',       label: 'Double Chance' },
  { key: 'draw_no_bet',         label: 'Draw No Bet' },
  { key: 'asian_handicap',      label: 'Asian Handicap' },
  { key: 'asian_handicap_alt_1', label: 'Asian Handicap (Alt)' },
  { key: 'asian_handicap_alt_2', label: 'Asian Handicap (Alt)' },
  { key: 'asian_handicap_alt_3', label: 'Asian Handicap (Alt)' },
  { key: 'spreads_alt_1',       label: 'Point Spread (Alt)' },
  { key: 'spreads_alt_2',       label: 'Point Spread (Alt)' },
  { key: 'ht_result',           label: 'Half-Time Result' },
  { key: 'ht_ft',               label: 'HT / Full-Time' },
  { key: 'btts_and_result',     label: 'BTTS & Result' },
  { key: 'totals_0_5',          label: 'Over/Under 0.5' },
  { key: 'totals_1_5',          label: 'Over/Under 1.5' },
  { key: 'totals_3_5',          label: 'Over/Under 3.5' },
  { key: 'totals_4_5',          label: 'Over/Under 4.5' },
  { key: 'odd_even_goals',      label: 'Odd/Even Goals' },
  { key: 'exact_goals',         label: 'Exact Goals' },
  { key: 'correct_score',       label: 'Correct Score' },
  { key: 'first_team_to_score', label: 'First Team to Score' },
  { key: 'goal_first_half',     label: 'Goal in 1st Half' },
  { key: 'win_to_nil',          label: 'Win to Nil' },
  { key: 'clean_sheet_home',    label: 'Home Clean Sheet' },
  { key: 'clean_sheet_away',    label: 'Away Clean Sheet' },
  { key: 'corners_8_5',         label: 'Total Corners O/U 8.5' },
  { key: 'corners_9_5',         label: 'Total Corners O/U 9.5' },
  { key: 'corners_10_5',        label: 'Total Corners O/U 10.5' },
  { key: 'corners_11_5',        label: 'Total Corners O/U 11.5' },
]

// ── Soccer market tab categories ────────────────────────────────────────────
const SOCCER_TABS = [
  {
    id: 'main' as const,
    label: 'Main',
    keys: new Set([
      'h2h', 'spreads', 'double_chance', 'draw_no_bet',
      'asian_handicap', 'asian_handicap_alt_1', 'asian_handicap_alt_2', 'asian_handicap_alt_3',
      'spreads_alt_1', 'spreads_alt_2',
    ]),
  },
  {
    id: 'goals' as const,
    label: 'Goals',
    keys: new Set([
      'totals', 'btts', 'btts_and_result', 'odd_even_goals', 'exact_goals',
      'totals_0_5', 'totals_1_5', 'totals_2_5', 'totals_3_5', 'totals_4_5',
      'first_team_to_score',
    ]),
  },
  {
    id: 'halves' as const,
    label: '1st Half',
    keys: new Set(['ht_result', 'ht_ft', 'goal_first_half']),
  },
  {
    id: 'specials' as const,
    label: 'Specials',
    keys: new Set([
      'correct_score', 'win_to_nil', 'clean_sheet_home', 'clean_sheet_away',
      'corners_8_5', 'corners_9_5', 'corners_10_5', 'corners_11_5',
    ]),
  },
] as const

type SoccerTabId = (typeof SOCCER_TABS)[number]['id']
type MarketsTabId = SoccerTabId | 'all'

function MarketsSection({ match, isFinished, isPostponed, onShareTip }: { match: MatchDetails['match']; isFinished?: boolean; isPostponed?: boolean; onShareTip?: (marketKey: string, outcome: { name: string; price: number }) => void }) {
  const { addSelection, isSelected } = useBetSlip()
  const [activeTab, setActiveTab] = useState<MarketsTabId>('all')

  if (!match.markets || match.markets.length === 0) return null

  // 'football' is the slug for soccer (European football) in this app's database.
  // Use tabs only for soccer matches with enough markets to warrant grouping.
  const isSoccer = (match.sport?.slug === 'football' || match.sport?.slug === 'soccer')

  const priorityKeys = MARKET_GROUP_ORDER.map(g => g.key)
  const orderedBase = [
    ...priorityKeys.map(k => match.markets!.find(m => m.key === k)).filter(Boolean),
    ...match.markets.filter(m => !priorityKeys.includes(m.key) && m.key !== 'h2h'),
  ] as NonNullable<typeof match.markets>

  // Keep the moneyline available in the market list as well as the match header.
  const h2hMarket = match.markets.find(m => m.key === 'h2h')
  const ordered = h2hMarket ? [h2hMarket, ...orderedBase] : orderedBase

  const useTabs = isSoccer && ordered.length > 5

  // Build per-tab market lists
  const allTabKeys = new Set(SOCCER_TABS.flatMap(t => [...t.keys]))
  const tabBuckets = useTabs
    ? SOCCER_TABS.reduce<Record<SoccerTabId, MatchMarket[]>>(
        (acc, tab) => {
          acc[tab.id] = ordered.filter(m => (tab.keys as ReadonlySet<string>).has(m.key))
          return acc
        },
        { main: [], goals: [], halves: [], specials: [] },
      )
    : null

  // Unclaimed markets (not in any bucket) go into Specials
  if (tabBuckets) {
    const unclaimed = ordered.filter(m => !allTabKeys.has(m.key) && m.key !== 'h2h')
    if (unclaimed.length) tabBuckets.specials.push(...unclaimed)
  }

  const availableTabs = useTabs
    ? SOCCER_TABS.filter(t => (tabBuckets![t.id]?.length ?? 0) > 0)
    : []

  const safeTab: MarketsTabId = activeTab === 'all' || availableTabs.some(t => t.id === activeTab)
    ? activeTab
    : (availableTabs[0]?.id ?? 'main')

  const visibleMarkets = useTabs
    ? safeTab === 'all' ? ordered : (tabBuckets![safeTab] ?? [])
    : ordered
  const matchName = `${match.homeTeam.name} vs ${match.awayTeam.name}`

  return (
    <Card>
      <CardContent className="p-3 space-y-2.5">
        {/* Header */}
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 flex-1 min-w-0">
            <TrendingUp className="h-3.5 w-3.5 flex-none" />
            Betting Markets
          </h3>
          <span className="text-[10px] text-muted-foreground flex-none">{ordered.length} markets</span>
          {isFinished ? (
            <span className="text-[10px] font-semibold text-rose-500/70 flex-none">Closed</span>
          ) : (
            <span className="text-[10px] text-muted-foreground flex-none">Bookmaker prices</span>
          )}
        </div>

        {/* Category tabs — soccer only, slides horizontally on mobile */}
        {useTabs && availableTabs.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              onClick={() => setActiveTab('all')}
              className={cn(
                'flex-none px-3 py-1 rounded-full text-[11px] font-medium transition-all whitespace-nowrap',
                safeTab === 'all'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-muted/70 text-muted-foreground hover:bg-muted',
              )}
            >
              All
              <span className="ml-1 opacity-50 text-[10px]">{ordered.length}</span>
            </button>
            {availableTabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex-none px-3 py-1 rounded-full text-[11px] font-medium transition-all whitespace-nowrap',
                  safeTab === tab.id
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-muted/70 text-muted-foreground hover:bg-muted',
                )}
              >
                {tab.label}
                <span className="ml-1 opacity-50 text-[10px]">{tabBuckets![tab.id].length}</span>
              </button>
            ))}
          </div>
        )}

        {/* Market rows */}
        <div className={`space-y-1.5 ${safeTab === 'all' ? 'max-h-[60vh] overflow-y-auto pr-1' : ''}`}>
          {visibleMarkets.map((mkt) => {
            // Never truncate provider markets here. Player props and
            // alternate lines commonly contain more than six outcomes.
            const displayOutcomes = mkt.outcomes
            const cols = displayOutcomes.length === 2 ? 'grid-cols-2'
              : displayOutcomes.length === 3 ? 'grid-cols-3'
              : 'grid-cols-2'

            return (
              <div key={mkt.key} className="space-y-0.5">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/80 leading-none px-0.5">
                  {mkt.name}
                </p>
                <div className={cn('grid gap-1', cols)}>
                  {displayOutcomes.map((o, oi) => {
                    const selected = !(isFinished || isPostponed) && isSelected(match.id, mkt.key, o.name)
                    return (
                      <div key={oi} className="relative group">
                        <button
                          disabled={isFinished || isPostponed}
                          onClick={isFinished ? undefined : () => addSelection({
                            matchId: match.id,
                            matchName,
                            marketKey: mkt.key,
                            marketName: mkt.name,
                            outcomeName: o.name,
                            price: o.price,
                            matchSlug: matchToSlug(match.id, match.homeTeam.name, match.awayTeam.name),
                          })}
                          className={cn(
                            'w-full flex items-center justify-between gap-1 rounded-md border px-1.5 py-1.5 transition-all',
                            isFinished ? 'cursor-default opacity-60' : 'active:scale-95',
                            selected
                              ? 'bg-primary/10 border-primary text-primary'
                              : 'bg-muted/40 border-border/50 text-foreground hover:bg-muted/70 hover:border-primary/40',
                          )}
                        >
                          <span className="text-[9px] text-muted-foreground truncate leading-tight text-left min-w-0 flex-1">
                            {o.name}
                          </span>
                          <span className={cn('text-[13px] font-black tabular-nums flex-none', selected ? 'text-primary' : '')}>
                            {o.price.toFixed(2)}
                          </span>
                        </button>
                        {!(isFinished || isPostponed) && onShareTip && (
                          <button
                            type="button"
                            title="Share as tip"
                            onClick={() => onShareTip(mkt.key, { name: o.name, price: o.price })}
                            className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-amber-500 text-amber-950 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-sm hover:bg-amber-400"
                          >
                            <Pencil className="h-2 w-2" />
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

// ===== Right rail =====

/**
 * Pre-match rail card.
 *
 * Before kick-off the right column used to hold nothing but the pick and an
 * empty market list, so desktop showed a long blank strip. This card fills
 * that space with the things a punter checks before the whistle: how long
 * until kick-off, where it is played, recent form, the head-to-head record,
 * table places and the key facts.
 */
function PreMatchRailCard({
  kickoffTime,
  timezone,
  leagueName,
  leagueId,
  leagueSlug,
  homeName,
  awayName,
  homeLogo,
  awayLogo,
  homeForm,
  awayForm,
  homePosition,
  awayPosition,
  h2h,
  venue,
  tv,
  keyFacts,
}: {
  kickoffTime: string
  timezone: string
  leagueName: string
  leagueId?: number
  leagueSlug?: string
  homeName: string
  awayName: string
  homeLogo?: string
  awayLogo?: string
  homeForm?: string
  awayForm?: string
  homePosition?: string
  awayPosition?: string
  h2h: { games: number; homeWins: number; draws: number; awayWins: number }
  venue?: string
  tv?: string
  keyFacts: string[]
}) {
  const [now, setNow] = useState<number | null>(null)

  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const kickoffMs = new Date(kickoffTime).getTime()
  const remaining = now === null ? 0 : Math.max(0, kickoffMs - now)
  const days = Math.floor(remaining / 86_400_000)
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000)
  const minutes = Math.floor((remaining % 3_600_000) / 60_000)
  const seconds = Math.floor((remaining % 60_000) / 1000)
  const started = now !== null && remaining === 0

  const formRow = (form: string | undefined) => {
    const chars = (form || '').replace(/[^WwDdLl]/g, '').slice(-5).toUpperCase().split('')
    if (chars.length === 0) return <span className="text-[10px] text-slate-400">No form</span>
    return (
      <span className="flex gap-0.5">
        {chars.map((r, i) => (
          <span
            key={i}
            className={cn(
              'flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold text-white',
              r === 'W' ? 'bg-emerald-500' : r === 'D' ? 'bg-amber-500' : 'bg-rose-500',
            )}
          >
            {r}
          </span>
        ))}
      </span>
    )
  }

  const totalH2h = h2h.homeWins + h2h.draws + h2h.awayWins || 1
  const leagueHref = leagueSlug ? `/competitions/${leagueSlug}` : '/competitions'

  return (
    <div className="overflow-hidden rounded-xl border border-[#c7d9f8] bg-white shadow-sm">
      <div className="flex items-center gap-2 bg-[linear-gradient(100deg,#0b2450_0%,#123a86_100%)] px-3 py-2 text-white">
        <Clock className="h-3.5 w-3.5 text-blue-200" />
        <p className="flex-1 text-[11px] font-extrabold uppercase tracking-wide">Before kick-off</p>
        <Link href={leagueHref} className="flex min-w-0 items-center gap-1 text-[10px] font-semibold text-blue-100 hover:text-white">
          <LeagueLogo leagueName={leagueName} leagueId={leagueId} size="xs" />
          <span className="max-w-[110px] truncate">{leagueName}</span>
        </Link>
      </div>

      {/* Countdown */}
      <div className="px-3 pt-3">
        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
          {started ? 'Starting now' : 'Kick-off in'}
        </p>
        <div className="mt-1 flex items-end gap-1.5">
          {(days > 0 || started
            ? [
                { v: days, l: 'days' },
                { v: hours, l: 'hrs' },
                { v: minutes, l: 'min' },
              ]
            : [
                { v: hours, l: 'hrs' },
                { v: minutes, l: 'min' },
                { v: seconds, l: 'sec' },
              ]
          ).map((block) => (
            <span key={block.l} className="flex min-w-[42px] flex-1 flex-col items-center rounded-lg bg-[#eef4ff] py-1.5">
              <span className="text-lg font-black leading-none tabular-nums text-[#0b2450]">
                {now === null ? '—' : String(block.v).padStart(2, '0')}
              </span>
              <span className="mt-0.5 text-[9px] font-semibold uppercase text-slate-500">{block.l}</span>
            </span>
          ))}
        </div>
        <p className="mt-2 text-[11px] font-semibold text-[#0b1e46]">
          {new Intl.DateTimeFormat('en-GB', {
            timeZone: timezone,
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          }).format(new Date(kickoffTime))}{' '}
          · {formatTime(kickoffTime, timezone)}
        </p>
        {venue && (
          <p className="mt-0.5 flex items-start gap-1 text-[10.5px] leading-snug text-slate-500">
            <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
            <span className="min-w-0 truncate">{venue}</span>
          </p>
        )}
        {tv && (
          <p className="mt-0.5 flex items-start gap-1 text-[10.5px] leading-snug text-slate-500">
            <Tv className="mt-0.5 h-3 w-3 shrink-0" />
            <span className="min-w-0">{tv}</span>
          </p>
        )}
      </div>

      {/* Form */}
      <div className="mx-3 mt-3 space-y-1.5 rounded-lg border border-slate-200 p-2">
        <p className="text-[9px] font-bold uppercase tracking-wide text-slate-400">Last 5</p>
        <div className="flex items-center gap-1.5">
          <TeamLogo teamName={homeName} logoUrl={homeLogo} size="xs" />
          <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-[#0b1e46]">{homeName}</span>
          {homePosition && <span className="shrink-0 text-[9px] font-bold text-slate-400">{homePosition}</span>}
          {formRow(homeForm)}
        </div>
        <div className="flex items-center gap-1.5">
          <TeamLogo teamName={awayName} logoUrl={awayLogo} size="xs" />
          <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-[#0b1e46]">{awayName}</span>
          {awayPosition && <span className="shrink-0 text-[9px] font-bold text-slate-400">{awayPosition}</span>}
          {formRow(awayForm)}
        </div>
      </div>

      {/* Head to head */}
      {h2h.games > 0 && (
        <div className="mx-3 mt-2 rounded-lg border border-slate-200 p-2">
          <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wide text-slate-400">
            <span>Head to head</span>
            <span>{h2h.games} games</span>
          </div>
          <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-slate-100">
            <span className="bg-emerald-500" style={{ width: `${(h2h.homeWins / totalH2h) * 100}%` }} />
            <span className="bg-slate-300" style={{ width: `${(h2h.draws / totalH2h) * 100}%` }} />
            <span className="bg-rose-500" style={{ width: `${(h2h.awayWins / totalH2h) * 100}%` }} />
          </div>
          <p className="mt-1 text-[10px] font-semibold text-slate-500">
            {homeName} {h2h.homeWins} · {h2h.draws} draw · {awayName} {h2h.awayWins}
          </p>
        </div>
      )}

      {/* What to watch */}
      {keyFacts.length > 0 && (
        <ul className="mx-3 mt-2 mb-3 space-y-1">
          <li className="text-[9px] font-bold uppercase tracking-wide text-slate-400">What to watch</li>
          {keyFacts.slice(0, 3).map((fact, i) => (
            <li key={i} className="flex items-start gap-1.5 text-[10.5px] leading-snug text-slate-600">
              <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-[#1d4ed8]" />
              <span className="min-w-0">{fact}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Right rail. The venue, competition, date, form and last meetings are already
 * in the Match Analysis tab and the Head to Head tab, so this column only
 * carries the pick and the live market list.
 */
function MatchInfoRail({
  match,
  isFinished,
  isPostponed,
  openTipWithPrefill,
}: {
  match: MatchDetails['match']
  isFinished?: boolean
  isPostponed?: boolean
  openTipWithPrefill?: (marketKey: string, outcome: { name: string; price: number }) => void
}) {
  if (!match.markets || match.markets.length === 0) {
    return (
      <div className="rounded-xl border border-[#c7d9f8] bg-white p-3 text-center shadow-sm">
        <Activity className="mx-auto h-5 w-5 text-[#93b4f7]" />
        <p className="mt-1 text-[12px] font-bold text-[#0b1e46]">Markets not open yet</p>
        <p className="mt-0.5 text-[10.5px] leading-snug text-slate-500">
          Bookmaker prices appear here as soon as they are published.
        </p>
      </div>
    )
  }
  return (
    <MarketsSection
      match={match}
      isFinished={isFinished}
      isPostponed={isPostponed}
      onShareTip={openTipWithPrefill}
    />
  )
}

// ===== Sub-components =====

function OddsButton({ label, sublabel, value, onClick, selected, disabled }: { label: string; sublabel: string; value: number; onClick?: () => void; selected?: boolean; disabled?: boolean }) {
  return (
    <div
      onClick={disabled ? undefined : onClick}
      className={cn(
        "rounded-xl border p-3 text-center transition-all",
        disabled
          ? "cursor-default opacity-50"
          : "cursor-pointer active:scale-95",
        selected && !disabled
          ? "bg-primary/25 border-primary/70"
          : "bg-white/8 border-white/15 hover:bg-white/15 hover:border-white/25",
      )}
    >
      <p className="text-[10px] uppercase tracking-widest text-white/40 font-medium">{label}</p>
      <p className={cn("text-xl font-black mt-0.5", selected && !disabled ? "text-primary" : "text-white")}>{value.toFixed(2)}</p>
      <p className="text-[9px] text-white/30 truncate mt-0.5">{sublabel}</p>
    </div>
  )
}

function OddsCardLarge({ label, sublabel, value, highlight }: { label: string; sublabel: string; value: number; highlight?: boolean }) {
  return (
    <div className={cn(
      "rounded-md border px-1.5 py-1.5 flex items-center justify-between gap-1 transition-all hover:bg-muted/70",
      highlight ? "border-primary/30 bg-primary/8" : "border-border/50 bg-muted/40"
    )}>
      <div className="min-w-0 flex-1">
        <p className="text-[9px] uppercase tracking-wide text-muted-foreground font-medium leading-tight">{label}</p>
        <p className="text-[10px] text-muted-foreground truncate leading-tight">{sublabel}</p>
      </div>
      <p className={cn("text-sm font-black tabular-nums flex-none", highlight ? "text-primary" : "text-foreground")}>{value.toFixed(2)}</p>
    </div>
  )
}

function H2HSummaryBar({ games, homeName }: { games: H2HGame[]; homeName: string }) {
  let hw = 0, draws = 0, aw = 0
  for (const g of games) {
    const hs = g.home.score ?? 0, as_ = g.away.score ?? 0
    const isHome = g.home.name === homeName
    if (hs > as_) isHome ? hw++ : aw++
    else if (as_ > hs) isHome ? aw++ : hw++
    else draws++
  }
  const total = hw + draws + aw || 1
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm font-semibold">
        <span className="text-emerald-600">{hw}W</span>
        <span className="text-muted-foreground">{draws}D</span>
        <span className="text-rose-500">{aw}W</span>
      </div>
      <div className="flex h-3 rounded-full overflow-hidden">
        <div className="bg-emerald-500 transition-all" style={{ width: `${(hw / total) * 100}%` }} />
        <div className="bg-muted transition-all" style={{ width: `${(draws / total) * 100}%` }} />
        <div className="bg-rose-500 transition-all" style={{ width: `${(aw / total) * 100}%` }} />
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{homeName}</span>
        <span>Draw</span>
        <span>Opponent</span>
      </div>
    </div>
  )
}

function H2HRow({ game, timezone, homeName }: { game: H2HGame; timezone: string; homeName?: string }) {
  const [expanded, setExpanded] = useState(false)
  const hs = game.home.score ?? 0
  const as_ = game.away.score ?? 0
  const homeWon = hs > as_
  const awayWon = as_ > hs
  const isFromCurrent = game.home.name === homeName
  const detailHref = game.matchId ? `/matches/${matchToSlug(game.matchId, game.home.name, game.away.name)}` : null

  return (
    <div className="rounded-xl border border-border/40 bg-muted/20 hover:bg-muted/40 transition-colors text-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(v => !v)}
        className="w-full text-left"
        aria-expanded={expanded}
        aria-label="Toggle match details"
      >
        <div className="flex items-center gap-1 px-2 py-2.5 sm:gap-2 sm:px-3">
          {/* Home team */}
          <div className="flex min-w-0 flex-1 items-center justify-end gap-1 sm:gap-2">
            <span className={cn("truncate text-xs font-medium sm:text-sm", homeWon && "font-bold text-emerald-600")}>{game.home.name}</span>
            <TeamLogo teamName={game.home.name} logoUrl={game.home.logo} size="sm" />
          </div>
          {/* Score */}
          <div className="flex shrink-0 flex-col items-center px-1">
            <div className="font-mono text-xs font-bold tabular-nums sm:text-sm whitespace-nowrap">
              <span className={cn(homeWon && "text-emerald-600")}>{game.home.score ?? '?'}</span>
              {' — '}
              <span className={cn(awayWon && "text-emerald-600")}>{game.away.score ?? '?'}</span>
            </div>
            <div className="flex items-center gap-0.5 text-[9px] text-muted-foreground sm:text-[10px]">
              {game.date ? formatDate(game.date, timezone, { year: true }) : ''}
              <ChevronDown className={cn("h-3 w-3 transition-transform", expanded && "rotate-180")} />
            </div>
          </div>
          {/* Away team */}
          <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
            <TeamLogo teamName={game.away.name} logoUrl={game.away.logo} size="sm" />
            <span className={cn("truncate text-xs font-medium sm:text-sm", awayWon && "font-bold text-emerald-600")}>{game.away.name}</span>
          </div>
          {/* Detail link */}
          {detailHref ? (
            <Link
              href={detailHref}
              onClick={e => e.stopPropagation()}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors"
              aria-label="Open match details"
              title="Open match details"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          ) : <div className="w-6 shrink-0" />}
        </div>
      </button>
      {expanded && (
        <div className="border-t border-border/40 bg-muted/30 px-3 py-2.5 text-[11px] text-muted-foreground space-y-1.5">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-muted-foreground/70">Result:</span>{' '}
              <span className="font-semibold text-foreground">
                {homeWon ? `${game.home.name} won` : awayWon ? `${game.away.name} won` : 'Draw'}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground/70">Total goals:</span>{' '}
              <span className="font-semibold text-foreground">{hs + as_}</span>
            </div>
            {game.league && (
              <div className="col-span-2">
                <span className="text-muted-foreground/70">Competition:</span>{' '}
                <span className="font-medium text-foreground">{game.league}</span>
              </div>
            )}
            {game.date && (
              <div className="col-span-2">
                <span className="text-muted-foreground/70">Played:</span>{' '}
                <span className="font-medium text-foreground">{formatDate(game.date, timezone, { year: true })}</span>
              </div>
            )}
          </div>
          {!isFromCurrent && (
            <p className="pt-1 border-t border-border/30 text-[10px] italic text-muted-foreground/80">
              Reverse fixture — home/away swapped from current matchup.
            </p>
          )}
          {detailHref && (
            <div className="pt-2 border-t border-border/30">
              <Link
                href={detailHref}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
              >
                View this match&apos;s full details
                <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Sidebar-specific pitch: always vertical (ignores md: breakpoints) ──
function SidebarPitch({ home, away }: { home: PitchData | null; away: PitchData | null }) {
  const awayColumnsTopDown = away ? [...away.columns].reverse() : []
  const homeColumnsTopDown = home?.columns ?? []
  return (
    <div
      className="relative overflow-hidden"
      style={{ background: 'linear-gradient(180deg, #1a5c2a 0%, #1e7a35 50%, #1a5c2a 100%)', minHeight: 420 }}
    >
      <svg className="absolute inset-0 w-full h-full opacity-25 pointer-events-none" viewBox="0 0 220 420" preserveAspectRatio="none">
        <rect x="6" y="6" width="208" height="408" fill="none" stroke="white" strokeWidth="1.5" />
        <line x1="6" y1="210" x2="214" y2="210" stroke="white" strokeWidth="1.5" />
        <circle cx="110" cy="210" r="38" fill="none" stroke="white" strokeWidth="1.5" />
        <circle cx="110" cy="210" r="2.5" fill="white" />
        <rect x="62" y="6" width="96" height="64" fill="none" stroke="white" strokeWidth="1" />
        <rect x="86" y="6" width="48" height="30" fill="none" stroke="white" strokeWidth="1" />
        <circle cx="110" cy="70" r="2.5" fill="white" />
        <rect x="62" y="350" width="96" height="64" fill="none" stroke="white" strokeWidth="1" />
        <rect x="86" y="384" width="48" height="30" fill="none" stroke="white" strokeWidth="1" />
        <circle cx="110" cy="350" r="2.5" fill="white" />
      </svg>
      <div className="relative flex flex-col px-1 py-2" style={{ minHeight: 420 }}>
        {/* Home — top half */}
        <div className="flex-1 flex flex-col min-h-0">
          {home && <TeamHeader team={home.team} align="center" />}
          <div className="flex flex-1 flex-col items-stretch justify-around gap-0.5">
            {homeColumnsTopDown.map((row, ri) => (
              <div key={ri} className="flex justify-around items-center gap-0.5 px-1">
                {row.map((p, pi) => <PitchPlayer key={pi} player={p} color="bg-rose-500" />)}
              </div>
            ))}
          </div>
        </div>
        {/* Half-way divider */}
        <div className="flex items-center gap-1 py-0.5 opacity-40">
          <div className="h-px flex-1 bg-white/40" />
          <div className="h-1.5 w-1.5 rounded-full bg-white/60" />
          <div className="h-px flex-1 bg-white/40" />
        </div>
        {/* Away — bottom half */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex flex-1 flex-col items-stretch justify-around gap-0.5">
            {awayColumnsTopDown.map((row, ri) => (
              <div key={ri} className="flex justify-around items-center gap-0.5 px-1">
                {row.map((p, pi) => <PitchPlayer key={pi} player={p} color="bg-sky-500" />)}
              </div>
            ))}
          </div>
          {away && <TeamHeader team={away.team} align="center" />}
        </div>
      </div>
    </div>
  )
}

// ── Basketball court SVG for sidebar ──
function BasketballCourtSVG({ homeName, awayName }: { homeName: string; awayName: string }) {
  return (
    <div className="relative" style={{ background: '#8B4513', minHeight: 120 }}>
      <svg viewBox="0 0 220 130" className="w-full" style={{ display: 'block' }}>
        {/* Court surface */}
        <rect width="220" height="130" fill="#c8802a" />
        {/* Court outline */}
        <rect x="5" y="5" width="210" height="120" fill="none" stroke="white" strokeWidth="1.5" />
        {/* Center line */}
        <line x1="5" y1="65" x2="215" y2="65" stroke="white" strokeWidth="1.5" />
        {/* Center circle */}
        <circle cx="110" cy="65" r="18" fill="none" stroke="white" strokeWidth="1.5" />
        {/* Home key (left) */}
        <rect x="5" y="37" width="48" height="56" fill="none" stroke="white" strokeWidth="1" />
        <ellipse cx="53" cy="65" rx="18" ry="18" fill="none" stroke="white" strokeWidth="1" strokeDasharray="4 2" />
        <circle cx="20" cy="65" r="4" fill="none" stroke="white" strokeWidth="1" />
        {/* Away key (right) */}
        <rect x="167" y="37" width="48" height="56" fill="none" stroke="white" strokeWidth="1" />
        <ellipse cx="167" cy="65" rx="18" ry="18" fill="none" stroke="white" strokeWidth="1" strokeDasharray="4 2" />
        <circle cx="200" cy="65" r="4" fill="none" stroke="white" strokeWidth="1" />
        {/* Labels */}
        <text x="32" y="12" fontSize="7" fill="white" opacity="0.7" textAnchor="middle">{homeName.split(' ')[0]}</text>
        <text x="190" y="12" fontSize="7" fill="white" opacity="0.7" textAnchor="middle">{awayName.split(' ')[0]}</text>
      </svg>
    </div>
  )
}

// ── Hockey rink SVG for sidebar ──
function HockeyRinkSVG({ homeName, awayName }: { homeName: string; awayName: string }) {
  return (
    <div className="relative">
      <svg viewBox="0 0 220 130" className="w-full" style={{ display: 'block' }}>
        {/* Rink surface */}
        <rect width="220" height="130" rx="20" fill="#c8e8f5" />
        {/* Rink outline */}
        <rect x="4" y="4" width="212" height="122" rx="18" fill="none" stroke="#1a6e9e" strokeWidth="2" />
        {/* Center red line */}
        <line x1="110" y1="4" x2="110" y2="126" stroke="#d42020" strokeWidth="2" />
        {/* Center circle */}
        <circle cx="110" cy="65" r="20" fill="none" stroke="#1a6e9e" strokeWidth="1.5" />
        <circle cx="110" cy="65" r="3" fill="#d42020" />
        {/* Home blue line (left) */}
        <line x1="73" y1="4" x2="73" y2="126" stroke="#1a6e9e" strokeWidth="1.5" />
        {/* Away blue line (right) */}
        <line x1="147" y1="4" x2="147" y2="126" stroke="#1a6e9e" strokeWidth="1.5" />
        {/* Home goal crease */}
        <rect x="4" y="48" width="22" height="34" fill="none" stroke="#1a6e9e" strokeWidth="1" />
        <ellipse cx="26" cy="65" rx="12" ry="14" fill="rgba(100,160,220,0.25)" stroke="#1a6e9e" strokeWidth="1" />
        {/* Away goal crease */}
        <rect x="194" y="48" width="22" height="34" fill="none" stroke="#1a6e9e" strokeWidth="1" />
        <ellipse cx="194" cy="65" rx="12" ry="14" fill="rgba(100,160,220,0.25)" stroke="#1a6e9e" strokeWidth="1" />
        {/* Labels */}
        <text x="37" y="12" fontSize="7" fill="#1a6e9e" opacity="0.8" textAnchor="middle">{homeName.split(' ')[0]}</text>
        <text x="183" y="12" fontSize="7" fill="#1a6e9e" opacity="0.8" textAnchor="middle">{awayName.split(' ')[0]}</text>
      </svg>
    </div>
  )
}

function SidebarLineupsPanel({
  lineups,
  match,
  sport,
  hasLineups,
}: {
  lineups: Lineups | null
  match: MatchDetails['match']
  sport: string
  hasLineups: boolean
}) {
  const hasData = lineups && (lineups.home || lineups.away)
  const [showBenchHome, setShowBenchHome] = useState(false)
  const [showBenchAway, setShowBenchAway] = useState(false)
  const isSoccer = sport === 'soccer' || sport === 'football' || sport === 'rugby'
  const isBasketball = sport === 'basketball'
  const isHockey = sport === 'ice-hockey' || sport === 'hockey' || sport === 'ice_hockey'

  const headerBadge = hasData && (
    <span className={cn(
      "ml-auto text-[10px] font-medium px-1.5 py-0.5 rounded-full",
      hasLineups ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"
    )}>
      {hasLineups ? "Confirmed" : "Predicted"}
    </span>
  )

  return (
    <section className="space-y-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10">
          <Shirt className="h-3.5 w-3.5 text-primary" />
        </div>
        <h2 className="text-sm font-bold text-foreground">
          {isSoccer ? 'Formation' : isBasketball ? 'Rosters' : isHockey ? 'Rosters' : 'Lineups'}
        </h2>
        {headerBadge}
      </div>

      {!hasData ? (
        <div className="rounded-xl border border-border bg-card px-3 py-8 text-center">
          {isSoccer ? (
            <>
              {/* Mini empty pitch placeholder */}
              <div className="mx-auto mb-3 rounded-lg overflow-hidden" style={{ width: 80, height: 110, background: 'linear-gradient(180deg,#1a5c2a,#1e7a35)' }}>
                <svg viewBox="0 0 80 110" className="w-full h-full opacity-20">
                  <rect x="4" y="4" width="72" height="102" fill="none" stroke="white" strokeWidth="1.5" />
                  <line x1="4" y1="55" x2="76" y2="55" stroke="white" strokeWidth="1.5" />
                  <circle cx="40" cy="55" r="14" fill="none" stroke="white" strokeWidth="1.5" />
                </svg>
              </div>
              <p className="text-xs font-medium text-muted-foreground">Formation not announced</p>
            </>
          ) : isBasketball ? (
            <>
              <div className="mx-auto mb-3 rounded-lg overflow-hidden" style={{ width: 80, height: 110, background: '#c8802a' }}>
                <svg viewBox="0 0 80 110" className="w-full h-full opacity-20">
                  <rect x="4" y="4" width="72" height="102" fill="none" stroke="white" strokeWidth="1.5" />
                  <line x1="4" y1="55" x2="76" y2="55" stroke="white" strokeWidth="1.5" />
                  <circle cx="40" cy="55" r="14" fill="none" stroke="white" strokeWidth="1.5" />
                </svg>
              </div>
              <p className="text-xs font-medium text-muted-foreground">Rosters not available</p>
            </>
          ) : (
            <>
              <Shirt className="h-8 w-8 mx-auto mb-2 opacity-25" />
              <p className="text-xs font-medium text-muted-foreground">Not announced yet</p>
            </>
          )}
          <p className="text-[10px] text-muted-foreground mt-0.5">Usually 1h before kickoff</p>
        </div>
      ) : isSoccer ? (
        /* ── SOCCER / RUGBY: real formation pitch ── */
        <div className="space-y-2">
          {/* Vertical pitch — always shown in sidebar regardless of breakpoint */}
          <div className="rounded-xl overflow-hidden" style={{ background: 'linear-gradient(180deg, #1a5c2a 0%, #1e7a35 50%, #1a5c2a 100%)' }}>
            <svg className="absolute inset-0 w-full h-full opacity-0 pointer-events-none" style={{ display: 'none' }} />
            {/* We render a compact VerticalPitch inline here to bypass md: breakpoints */}
            <SidebarPitch home={buildPitchData(lineups.home)} away={buildPitchData(lineups.away)} />
          </div>
          {/* Bench toggles */}
          {lineups.home && lineups.home.bench.length > 0 && (
            <div className="rounded-lg border border-border bg-card overflow-hidden">
              <button
                className="flex w-full items-center justify-between px-2.5 py-2 text-[11px] font-semibold hover:bg-muted/40 transition-colors"
                onClick={() => setShowBenchHome(v => !v)}
              >
                <span className="flex items-center gap-1.5">
                  <TeamLogo teamName={match.homeTeam.name} logoUrl={match.homeTeam.logo} size="xs" />
                  {match.homeTeam.name} bench
                </span>
                {showBenchHome ? <ChevronUp className="h-3 w-3 opacity-60" /> : <ChevronDown className="h-3 w-3 opacity-60" />}
              </button>
              {showBenchHome && (
                <div className="border-t border-border/40 p-2 space-y-0.5">
                  {lineups.home.bench.slice(0, 9).map((p, i) => (
                    <div key={i} className="flex items-center gap-1.5 py-0.5">
                      <span className="w-4 text-[10px] font-mono text-muted-foreground">{p.jersey || '—'}</span>
                      <span className="text-[10px] truncate flex-1">{p.name}</span>
                      {p.position && <span className="text-[9px] text-muted-foreground uppercase">{p.position.slice(0, 3)}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {lineups.away && lineups.away.bench.length > 0 && (
            <div className="rounded-lg border border-border bg-card overflow-hidden">
              <button
                className="flex w-full items-center justify-between px-2.5 py-2 text-[11px] font-semibold hover:bg-muted/40 transition-colors"
                onClick={() => setShowBenchAway(v => !v)}
              >
                <span className="flex items-center gap-1.5">
                  <TeamLogo teamName={match.awayTeam.name} logoUrl={match.awayTeam.logo} size="xs" />
                  {match.awayTeam.name} bench
                </span>
                {showBenchAway ? <ChevronUp className="h-3 w-3 opacity-60" /> : <ChevronDown className="h-3 w-3 opacity-60" />}
              </button>
              {showBenchAway && (
                <div className="border-t border-border/40 p-2 space-y-0.5">
                  {lineups.away.bench.slice(0, 9).map((p, i) => (
                    <div key={i} className="flex items-center gap-1.5 py-0.5">
                      <span className="w-4 text-[10px] font-mono text-muted-foreground">{p.jersey || '—'}</span>
                      <span className="text-[10px] truncate flex-1">{p.name}</span>
                      {p.position && <span className="text-[9px] text-muted-foreground uppercase">{p.position.slice(0, 3)}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : isBasketball ? (
        /* ── BASKETBALL: court with team info ── */
        <div className="space-y-2">
          <div className="rounded-xl overflow-hidden" style={{ background: '#7c4a1a' }}>
            <BasketballCourtSVG homeName={match.homeTeam.name} awayName={match.awayTeam.name} />
          </div>
          {[
            { roster: lineups.home, team: match.homeTeam, color: 'bg-rose-500' },
            { roster: lineups.away, team: match.awayTeam, color: 'bg-sky-500' },
          ].map(({ roster, team, color }) => roster ? (
            <div key={team.name} className="rounded-lg border border-border bg-card overflow-hidden">
              <div className="flex items-center gap-2 px-2.5 py-2 border-b border-border/40">
                <div className={cn("h-2 w-2 rounded-full shrink-0", color)} />
                <TeamLogo teamName={team.name} logoUrl={team.logo} size="xs" />
                <span className="text-[11px] font-bold truncate">{team.name}</span>
              </div>
              <div className="p-2 space-y-0.5">
                {(roster.starting || []).slice(0, 5).map((p, i) => (
                  <div key={i} className="flex items-center gap-1.5 py-0.5">
                    <span className="w-4 text-[10px] font-mono text-muted-foreground">{p.jersey || (i + 1)}</span>
                    <span className="text-[10px] truncate flex-1">{p.name}</span>
                    {p.position && <span className="text-[9px] text-muted-foreground uppercase">{p.position.slice(0, 2)}</span>}
                  </div>
                ))}
              </div>
            </div>
          ) : null)}
        </div>
      ) : isHockey ? (
        /* ── HOCKEY: ice rink ── */
        <div className="space-y-2">
          <div className="rounded-xl overflow-hidden">
            <HockeyRinkSVG homeName={match.homeTeam.name} awayName={match.awayTeam.name} />
          </div>
          {[
            { roster: lineups.home, team: match.homeTeam },
            { roster: lineups.away, team: match.awayTeam },
          ].map(({ roster, team }) => roster ? (
            <div key={team.name} className="rounded-lg border border-border bg-card overflow-hidden">
              <div className="flex items-center gap-2 px-2.5 py-2 border-b border-border/40">
                <TeamLogo teamName={team.name} logoUrl={team.logo} size="xs" />
                <span className="text-[11px] font-bold truncate">{team.name}</span>
              </div>
              <div className="p-2 space-y-0.5">
                {(roster.starting || []).slice(0, 6).map((p, i) => (
                  <div key={i} className="flex items-center gap-1.5 py-0.5">
                    <span className="w-4 text-[10px] font-mono text-muted-foreground">{p.jersey || (i + 1)}</span>
                    <span className="text-[10px] truncate flex-1">{p.name}</span>
                    {p.position && <span className="text-[9px] text-muted-foreground uppercase">{p.position.slice(0, 2)}</span>}
                  </div>
                ))}
              </div>
            </div>
          ) : null)}
        </div>
      ) : (
        /* ── DEFAULT: plain compact list ── */
        <div className="space-y-3">
          {[
            { roster: lineups.home, team: match.homeTeam, side: "Home" },
            { roster: lineups.away, team: match.awayTeam, side: "Away" },
          ].map(({ roster, team, side }) =>
            roster ? (
              <div key={side} className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="flex items-center gap-2 border-b border-border/50 px-2.5 py-2">
                  <TeamLogo teamName={team.name} logoUrl={team.logo} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-foreground truncate">{team.name}</p>
                    {roster.formation && <p className="text-[10px] text-muted-foreground">{roster.formation}</p>}
                  </div>
                </div>
                <div className="p-2 space-y-0.5">
                  {(roster.starting || []).slice(0, 11).map((p, i) => (
                    <div key={i} className="flex items-center gap-1.5 py-0.5">
                      <span className="w-4 text-center text-[10px] font-mono text-muted-foreground shrink-0">{p.jersey || (i + 1)}</span>
                      <span className="text-[11px] text-foreground truncate flex-1">{p.name}</span>
                      {p.position && <span className="text-[9px] text-muted-foreground uppercase font-medium shrink-0">{p.position.slice(0, 3)}</span>}
                    </div>
                  ))}
                </div>
              </div>
            ) : null
          )}
        </div>
      )}
    </section>
  )
}

function RosterCard({ side, roster, isConfirmed }: { side: string; roster: TeamRoster; isConfirmed?: boolean }) {
  const [showBench, setShowBench] = useState(false)
  return (
    <Card className="overflow-hidden">
      <div className="px-4 pt-4 pb-3 border-b border-border/50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TeamLogo teamName={roster.teamName || ''} logoUrl={roster.teamLogo} size="sm" />
            <div>
              <p className="text-sm font-bold">{roster.teamName}</p>
              <p className="text-xs text-muted-foreground">
                {side}{roster.formation ? ` • ${roster.formation}` : ''}
              </p>
            </div>
          </div>
          <Badge className={cn(
            "text-[9px] px-2 py-0.5",
            isConfirmed
              ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
              : "bg-amber-500/15 text-amber-600 border-amber-500/30"
          )}>
            {isConfirmed ? 'Confirmed' : 'Predicted'}
          </Badge>
        </div>
        {roster.coach && (
          <p className="mt-2 text-xs text-muted-foreground flex items-center gap-1">
            <Users className="h-3 w-3" />Coach: <span className="font-medium text-foreground">{roster.coach}</span>
          </p>
        )}
      </div>
      <CardContent className="p-3">
        {(roster.starting?.length ?? 0) > 0 && (
          <>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Starting XI</p>
            <div className="mb-3 space-y-0.5">
              {(roster.starting || []).map((p, i) => <PlayerRow key={i} player={p} />)}
            </div>
          </>
        )}
        {roster.bench.length > 0 && (
          <>
            <button
              className="flex w-full items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5 hover:text-foreground transition-colors"
              onClick={() => setShowBench(!showBench)}
            >
              {showBench ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              Bench ({roster.bench.length})
            </button>
            {showBench && (
              <div className="space-y-0.5">
                {roster.bench.slice(0, 12).map((p, i) => <PlayerRow key={i} player={p} bench />)}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

function PlayerRow({ player, bench }: { player: Player; bench?: boolean }) {
  const Wrapper: React.ElementType = player.id ? Link : 'div'
  const wrapperProps = player.id
    ? { href: playerHref(player.fullName || player.name, player.id) }
    : {}
  return (
    <Wrapper
      {...(wrapperProps as Record<string, unknown>)}
      className={cn(
        "group flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors",
        player.id ? "hover:bg-primary/10 cursor-pointer" : "hover:bg-muted/50",
        bench && "opacity-70",
      )}
    >
      <span className="w-6 text-center font-mono text-xs text-muted-foreground shrink-0">{player.jersey || '-'}</span>
      <PlayerAvatar
        id={player.id}
        name={player.fullName || player.name}
        headshot={player.headshot}
        size="sm"
        ring="border"
        noLink
      />
      <span className={cn(
        "flex-1 truncate font-medium",
        player.id && "group-hover:text-primary group-hover:underline underline-offset-2",
      )}>{player.fullName || player.name}</span>
      {player.position && (
        <Badge variant="outline" className="text-[9px] py-0 px-1.5 shrink-0">{player.position}</Badge>
      )}
    </Wrapper>
  )
}

function NewsRow({ item }: { item: NewsItem }) {
  const inner = (
    <div className="flex gap-3 rounded-xl p-2 transition-colors hover:bg-muted/50">
      {item.image && (
        <Image src={item.image} alt="" width={80} height={60} className="h-16 w-20 shrink-0 rounded-lg object-cover" unoptimized />
      )}
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-semibold leading-snug">{item.headline}</p>
        {item.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.description}</p>}
        {item.published && (
          <p className="mt-1.5 text-[10px] text-muted-foreground/60">
            {new Date(item.published).toLocaleDateString()}
          </p>
        )}
      </div>
    </div>
  )
  // Open the article on our own news reader page instead of jumping to ESPN.
  // We pass the article metadata as URL params so the reader can render it
  // inline without an additional roundtrip.
  if (!item.headline) return inner
  const params = new URLSearchParams()
  params.set('headline', item.headline)
  if (item.description) params.set('description', item.description)
  if (item.image) params.set('image', item.image)
  if (item.published) params.set('published', item.published)
  if (item.link) params.set('source_url', item.link)
  if (item.source) params.set('source', item.source)
  return (
    <Link href={`/news/article?${params.toString()}`}>
      {inner}
    </Link>
  )
}

// ===== TipCard Component =====
// ─── Team Stats tab (live + finished) ───────────────────────────────────────
function TeamStatsTab({
  teamStats, homeName, awayName, homeLogo, awayLogo, homeTeamId, awayTeamId, homeForm, awayForm, sportTag, isLive, isFinished,
}: {
  teamStats: TeamStatsBlock | null
  homeName: string
  awayName: string
  homeLogo?: string
  awayLogo?: string
  homeTeamId?: string
  awayTeamId?: string
  homeForm?: string
  awayForm?: string
  sportTag?: string | null
  isLive: boolean
  isFinished: boolean
}) {
  if (!teamStats || (teamStats.home.stats.length === 0 && teamStats.away.stats.length === 0)) {
    const showPreMatchForm = !isLive && !isFinished && Boolean(homeForm || awayForm)
    return (
      <Card>
        <CardContent className={showPreMatchForm ? 'space-y-4 p-4' : 'py-14 text-center text-muted-foreground'}>
          {showPreMatchForm ? (
            <>
              <div className="text-center">
                <BarChart3 className="mx-auto mb-3 h-10 w-10 opacity-30" />
                <p className="font-semibold">Pre-match analysis</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Live match statistics will appear after kickoff. Recent form is available now.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  { name: homeName, form: homeForm },
                  { name: awayName, form: awayForm },
                ].map(team => (
                  <div key={team.name} className="rounded-lg border border-border/60 p-3">
                    <p className="mb-2 text-sm font-semibold">{team.name}</p>
                    {team.form ? (
                      <div className="flex items-center gap-1.5" aria-label={`${team.name} recent form`}>
                        {team.form.split('').slice(0, 5).map((result, index) => (
                          <FormBadge key={`${team.name}-${index}`} result={result} />
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">Recent form is not available.</p>
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <BarChart3 className="mx-auto mb-3 h-12 w-12 opacity-30" />
              <p className="font-semibold">
                {isFinished ? 'No statistics available' : isLive ? 'Stats loading…' : 'Stats appear once the match starts'}
              </p>
              <p className="mt-1 text-sm">
                {isFinished
                  ? 'Statistics were not published for this fixture.'
                  : isLive
                  ? 'Live possession, shots and more will appear shortly.'
                  : 'Live possession, shots and more will show here once the whistle blows.'}
              </p>
            </>
          )}
        </CardContent>
      </Card>
    )
  }

  // Pair up stats by name, preferring labels from the home side.
  const map = new Map<string, { label: string; home: string; away: string }>()
  for (const s of teamStats.home.stats) {
    map.set(s.name, { label: s.label, home: s.displayValue, away: '' })
  }
  for (const s of teamStats.away.stats) {
    const existing = map.get(s.name)
    if (existing) existing.away = s.displayValue
    else map.set(s.name, { label: s.label, home: '', away: s.displayValue })
  }
  const rows = Array.from(map.values()).filter(r => r.home || r.away)

  return (
    <Card>
      <div className="flex items-center justify-between gap-4 px-4 pt-4 pb-3 border-b border-border/50">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold">Team Stats</h3>
          {isLive && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-rose-500">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
              Live
            </span>
          )}
        </div>
      </div>
      <CardContent className="p-4">
        <div className="mb-4 grid grid-cols-3 items-center gap-2 text-xs font-semibold">
          {homeTeamId ? (
            <Link
              href={teamHref(homeName, homeTeamId, sportTag)}
              className="group flex items-center gap-2 justify-end text-right hover:text-primary"
            >
              <span className="truncate group-hover:underline">{homeName}</span>
              <TeamLogo teamName={homeName} logoUrl={homeLogo} size="xs" />
            </Link>
          ) : (
            <div className="flex items-center gap-2 justify-end text-right">
              <span className="truncate">{homeName}</span>
              <TeamLogo teamName={homeName} logoUrl={homeLogo} size="xs" />
            </div>
          )}
          <div className="text-center text-[10px] uppercase tracking-wider text-muted-foreground">vs</div>
          {awayTeamId ? (
            <Link
              href={teamHref(awayName, awayTeamId, sportTag)}
              className="group flex items-center gap-2 hover:text-primary"
            >
              <TeamLogo teamName={awayName} logoUrl={awayLogo} size="xs" />
              <span className="truncate group-hover:underline">{awayName}</span>
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <TeamLogo teamName={awayName} logoUrl={awayLogo} size="xs" />
              <span className="truncate">{awayName}</span>
            </div>
          )}
        </div>
        <div className="space-y-3">
          {rows.map((row, i) => <StatComparisonRow key={i} {...row} />)}
        </div>
      </CardContent>
    </Card>
  )
}

function StatComparisonRow({ label, home, away }: { label: string; home: string; away: string }) {
  // Try to derive bar widths from numeric values when possible.
  const hNum = parseFloat((home || '').replace(/[^\d.\-]/g, ''))
  const aNum = parseFloat((away || '').replace(/[^\d.\-]/g, ''))
  const hasNums = Number.isFinite(hNum) && Number.isFinite(aNum) && (hNum + aNum) > 0
  const total = hasNums ? hNum + aNum : 1
  const hPct = hasNums ? Math.max(2, Math.round((hNum / total) * 100)) : 50
  const aPct = hasNums ? 100 - hPct : 50
  const hLeads = hasNums && hNum > aNum
  const aLeads = hasNums && aNum > hNum

  return (
    <div>
      <div className="mb-1 grid grid-cols-3 items-center gap-2 text-xs">
        <span className={cn("text-right font-mono font-bold", hLeads && "text-primary")}>{home || '—'}</span>
        <span className="text-center text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>
        <span className={cn("font-mono font-bold", aLeads && "text-primary")}>{away || '—'}</span>
      </div>
      <div className="flex items-center gap-1 h-1.5">
        <div className="flex-1 bg-muted rounded-l-full overflow-hidden flex justify-end">
          <div
            className={cn("h-full transition-all", hLeads ? "bg-primary" : "bg-muted-foreground/40")}
            style={{ width: `${hPct}%` }}
          />
        </div>
        <div className="flex-1 bg-muted rounded-r-full overflow-hidden">
          <div
            className={cn("h-full transition-all", aLeads ? "bg-primary" : "bg-muted-foreground/40")}
            style={{ width: `${aPct}%` }}
          />
        </div>
      </div>
    </div>
  )
}

function TipCard({ tip }: { tip: MatchTip }) {
  const { isAuthenticated } = useAuth()
  const { open: openAuthModal } = useAuthModal()
  const [likes, setLikes] = useState<number>(tip.likes)
  const [liked, setLiked] = useState<boolean>(!!tip.liked)
  const [commentCount, setCommentCount] = useState<number>(tip.comments)
  const [showComments, setShowComments] = useState<boolean>(false)
  const [comments, setComments] = useState<TipCommentDto[]>([])
  const [commentsLoaded, setCommentsLoaded] = useState<boolean>(false)
  const [draft, setDraft] = useState<string>('')
  const [posting, setPosting] = useState<boolean>(false)

  const tipsterUrl = tipsterHref(
    tip.tipster.username || tip.tipster.displayName,
    tip.tipster.username || tip.tipster.id,
  )

  const handleLike = async () => {
    if (!isAuthenticated) { openAuthModal('login'); return }
    const prevLiked = liked, prevLikes = likes
    setLiked(!prevLiked)
    setLikes(l => l + (prevLiked ? -1 : 1))
    try {
      const res = await fetch(`/api/tips/${tip.id}/like`, { method: prevLiked ? 'DELETE' : 'POST' })
      if (!res.ok) throw new Error('failed')
      const data = await res.json()
      setLikes(data.count)
      setLiked(data.liked)
    } catch {
      setLiked(prevLiked); setLikes(prevLikes)
    }
  }

  const loadComments = async () => {
    setShowComments(s => !s)
    if (commentsLoaded) return
    try {
      const r = await fetch(`/api/tips/${tip.id}/comments`)
      if (r.ok) {
        const j = await r.json()
        setComments(j.comments || [])
      }
    } finally { setCommentsLoaded(true) }
  }

  const submitComment = async () => {
    const text = draft.trim()
    if (!text) return
    if (!isAuthenticated) { openAuthModal('login'); return }
    setPosting(true)
    try {
      const r = await fetch(`/api/tips/${tip.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: text }),
      })
      if (r.ok) {
        const j = await r.json()
        setComments(c => [...c, j.comment])
        setCommentCount(c => c + 1)
        setDraft('')
      }
    } finally { setPosting(false) }
  }

  const confidenceColor =
    tip.confidence >= 80 ? 'text-emerald-500' :
    tip.confidence >= 65 ? 'text-amber-500' :
    'text-muted-foreground'

  return (
    <Card className={cn(
      "overflow-hidden transition-all hover:shadow-sm",
      tip.tipster.isPremium && tip.isPremium && "border-amber-500/20"
    )}>
      {/* Compact single-row header */}
      <div className={cn(
        "flex items-center justify-between gap-2 px-3 py-2",
        tip.tipster.isPremium && tip.isPremium && "bg-gradient-to-r from-amber-500/5 to-transparent"
      )}>
        <Link href={tipsterUrl} className="flex items-center gap-2 hover:opacity-80 min-w-0 flex-1">
          <Avatar className="h-7 w-7 shrink-0 border border-primary/20">
            {tip.tipster.avatar && <AvatarImage src={tip.tipster.avatar} alt={tip.tipster.displayName} />}
            <AvatarFallback className="text-[10px] font-bold bg-primary/10 text-primary">
              {tip.tipster.displayName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="font-semibold text-xs truncate">{tip.tipster.displayName}</span>
              {tip.tipster.isPremium && (
                <Badge className="h-3.5 shrink-0 gap-0.5 bg-amber-500/15 text-amber-600 border-amber-500/30 text-[8px] px-1">
                  <Star className="h-2 w-2 fill-current" />PRO
                </Badge>
              )}
              {tip.tipster.verified && (
                <CheckCircle2 className="h-3 w-3 shrink-0 text-primary" />
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <span className="text-emerald-500 font-semibold">{tip.tipster.winRate}%</span>
              <span className={cn(tip.tipster.roi > 0 ? "text-emerald-500" : "text-rose-500", "font-semibold")}>
                {tip.tipster.roi > 0 ? '+' : ''}{tip.tipster.roi}% ROI
              </span>
              <span>·</span>
              <span>{tip.tipster.followers.toLocaleString()} followers</span>
            </div>
          </div>
        </Link>
        {/* Compact stake dots inline */}
        <div className="flex items-center gap-0.5 shrink-0" title={`Stake ${tip.stake}/5`}>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className={cn("h-1.5 w-1.5 rounded-sm", i < tip.stake ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
      </div>

      {/* Pick row: market + pick + odds + conf in one strip */}
      <div className="px-3 pb-2">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0 rounded-lg bg-primary/5 border border-primary/15 px-2.5 py-1.5">
            <div className="text-[9px] uppercase tracking-wide text-muted-foreground font-medium">{tip.market}</div>
            <div className="text-sm font-bold text-primary leading-tight truncate">{tip.prediction}</div>
          </div>
          <div className="rounded-lg bg-emerald-500/8 border border-emerald-500/20 px-2 py-1.5 text-center min-w-[52px]">
            <div className="text-[9px] uppercase tracking-wide text-muted-foreground font-medium">Odds</div>
            <div className="text-sm font-bold text-emerald-500">{tip.odds.toFixed(2)}</div>
          </div>
          <div className="rounded-lg bg-muted/50 px-2 py-1.5 text-center min-w-[46px]">
            <div className="text-[9px] uppercase tracking-wide text-muted-foreground font-medium">Conf.</div>
            <div className={cn("text-sm font-bold", confidenceColor)}>{tip.confidence}%</div>
          </div>
        </div>

        {/* Analysis (compact) */}
        {tip.isPremium && tip.tipster.isPremium ? (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-amber-500/8 border border-amber-500/20 px-2.5 py-1.5">
            <div className="flex items-center gap-1.5 text-amber-600 text-xs">
              <Lock className="h-3 w-3 shrink-0" />
              <span>Premium analysis — Subscribe to unlock</span>
            </div>
            <Button size="sm" variant="outline" className="h-6 shrink-0 border-amber-500/40 text-amber-600 hover:bg-amber-500/10 text-[10px] px-2">
              Unlock
            </Button>
          </div>
        ) : (
          <p className="mt-1.5 text-xs text-muted-foreground leading-snug line-clamp-2">{tip.analysis}</p>
        )}
      </div>

      {/* Footer with real likes + comments toggle */}
      <div className="flex items-center justify-between gap-2 border-t border-border/40 px-2 py-1">
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost" size="sm"
            className={cn("h-6 gap-1 px-1.5 text-[11px]", liked && "text-emerald-500")}
            onClick={handleLike}
          >
            <ThumbsUp className={cn("h-3 w-3", liked && "fill-current")} />{likes}
          </Button>
          <Button
            variant="ghost" size="sm"
            className={cn("h-6 gap-1 px-1.5 text-[11px]", showComments && "text-primary")}
            onClick={loadComments}
          >
            <MessageCircle className="h-3 w-3" />{commentCount}
          </Button>
        </div>
        <div className="flex items-center gap-1.5">
          {tip.status === 'won' && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/12 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-600 border border-emerald-500/20">
              <CheckCircle2 className="h-2.5 w-2.5" />WON
            </span>
          )}
          {tip.status === 'lost' && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/12 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-rose-500 border border-rose-500/20">
              ✕ LOST
            </span>
          )}
          {tip.status === 'void' && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-muted-foreground border border-border">
              VOID
            </span>
          )}
          <span className="text-[10px] text-muted-foreground">
            {new Date(tip.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>

      {/* Comment thread */}
      {showComments && (
        <div className="border-t border-border/40 px-3 py-2 space-y-2 bg-muted/20">
          {comments.length === 0 ? (
            <p className="text-[11px] text-muted-foreground text-center py-1">No comments yet — be the first.</p>
          ) : (
            <ul className="space-y-1.5 max-h-60 overflow-auto">
              {comments.map(c => (
                <li key={c.id} className="text-xs">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-semibold text-foreground">{c.authorName}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(c.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-muted-foreground leading-snug">{c.content}</p>
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-end gap-1.5">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitComment() } }}
              placeholder={isAuthenticated ? 'Add a comment...' : 'Sign in to comment'}
              disabled={!isAuthenticated || posting}
              rows={1}
              className="flex-1 resize-none rounded-md border border-border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <Button size="sm" className="h-7 px-2 text-[11px]" onClick={submitComment} disabled={!draft.trim() || posting}>
              Post
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
