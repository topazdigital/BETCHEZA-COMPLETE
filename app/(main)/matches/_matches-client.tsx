'use client';
export const dynamic = 'force-dynamic';

import { useState, useMemo, Suspense, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  Calendar, Search, Clock, ChevronDown, ChevronRight, CalendarDays, CalendarClock,
  Flame, TrendingUp, Star, Trophy, Zap, ChevronUp, Globe, BarChart2, ListFilter, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { SportsFilter } from '@/components/sports/sports-filter';
import { BestBetsPanel } from '@/components/home/best-bets-panel';
import { MatchCardNew } from '@/components/matches/match-card-new';
import { MatchRowLight } from '@/components/matches/match-row-light';
import { MatchPreviewDialog, type PreviewMatch } from '@/components/matches/match-preview-dialog';
import { FlagIcon } from '@/components/ui/flag-icon';
import { SportIcon, LeagueFlag, LeagueLogo } from '@/components/ui/team-logo';
import { getSportIcon } from '@/lib/sports-data';
import { Spinner } from '@/components/ui/spinner';
import { useMatches, useMatchStats } from '@/lib/hooks/use-matches';
import useSWR from 'swr';
import { ALL_SPORTS, ALL_LEAGUES } from '@/lib/sports-data';
import { resolveLeagueSlug } from '@/lib/league-aliases';
import type { Match } from '@/lib/api/sports-api';
import { cn } from '@/lib/utils';
import { getBrowserTimezone, isToday as isTodayTz } from '@/lib/utils/timezone';
import { isLiveMatchStatus } from '@/lib/utils/live-status';

type DateTab = 'today' | 'upcoming' | 'calendar';

function toLocalISODate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toLocalISO(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return toLocalISODate(d);
}

// statusOptions is now computed inside MatchesContent based on tab/date context

const POPULAR_LEAGUES = [
  { slug: 'eng.1', name: 'Premier League', country: 'England', countryCode: 'GB-ENG' },
  { slug: 'esp.1', name: 'La Liga', country: 'Spain', countryCode: 'ES' },
  { slug: 'ger.1', name: 'Bundesliga', country: 'Germany', countryCode: 'DE' },
  { slug: 'ita.1', name: 'Serie A', country: 'Italy', countryCode: 'IT' },
  { slug: 'fra.1', name: 'Ligue 1', country: 'France', countryCode: 'FR' },
  { slug: 'uefa.champions', name: 'Champions League', country: 'UEFA', countryCode: 'EU' },
  { slug: 'nba', name: 'NBA', country: 'USA', countryCode: 'US' },
  { slug: 'nfl', name: 'NFL', country: 'USA', countryCode: 'US' },
  { slug: 'mlb', name: 'MLB', country: 'USA', countryCode: 'US' },
];

/* ─── Left sidebar panel ─── */
function MatchesLeftSidebar({
  selectedSportId,
  onSelectSport,
  matchCounts,
  liveCount,
  todayCount,
  dateTab,
  onDateTab,
  calendarDate,
  onCalendarDate,
  leagueFilter,
  onLeagueFilter,
  allMatchCount,
}: {
  selectedSportId: number | null;
  onSelectSport: (id: number | null) => void;
  matchCounts: Record<number, number>;
  liveCount: number;
  todayCount: number;
  dateTab: DateTab;
  onDateTab: (t: DateTab) => void;
  calendarDate: string;
  onCalendarDate: (d: string) => void;
  leagueFilter: string;
  onLeagueFilter: (l: string) => void;
  allMatchCount: number;
}) {
  const [sportExpanded, setSportExpanded] = useState(true);
  const [leagueExpanded, setLeagueExpanded] = useState(true);
  const tomorrowKey = toLocalISO(1);
  const in7Key = toLocalISO(7);

  const dateShortcuts = [
    { label: 'Today', icon: Clock, action: () => { onDateTab('today'); } },
    {
      label: 'Tomorrow', icon: CalendarClock, action: () => {
        onDateTab('calendar'); onCalendarDate(tomorrowKey);
      }
    },
    {
      label: 'This Week', icon: CalendarDays, action: () => {
        onDateTab('calendar'); onCalendarDate(in7Key);
      }
    },
    { label: 'Upcoming', icon: TrendingUp, action: () => onDateTab('upcoming') },
  ];

  return (
    <aside className="hidden lg:flex flex-col w-52 xl:w-60 shrink-0 border-r border-border bg-card/30">
      <div className="flex-1 overflow-y-auto p-3 space-y-4">

        {/* Stats strip */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-2.5 text-center">
            <div className="flex items-center justify-center gap-1 mb-0.5">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-rose-500" />
              </span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-rose-500">Live</span>
            </div>
            <div className="text-xl font-black text-rose-500">{liveCount}</div>
          </div>
          <div className="rounded-xl border border-border bg-card p-2.5 text-center">
            <div className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground mb-0.5">Today</div>
            <div className="text-xl font-black text-foreground">{todayCount}</div>
          </div>
        </div>

        {/* Date shortcuts */}
        <div className="space-y-0.5">
          <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground px-1 mb-1.5">Browse By Date</p>
          {dateShortcuts.map(({ label, icon: Icon, action }) => {
            const isActive =
              label === 'Today' ? dateTab === 'today' :
              label === 'Upcoming' ? dateTab === 'upcoming' :
              label === 'Tomorrow' ? (dateTab === 'calendar' && calendarDate === tomorrowKey) :
              label === 'This Week' ? (dateTab === 'calendar' && calendarDate === in7Key) : false;
            return (
              <button
                key={label}
                onClick={action}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {label}
              </button>
            );
          })}
          {/* Custom date picker */}
          <div className="pt-1">
            <Input
              type="date"
              value={calendarDate}
              onChange={(e) => { onCalendarDate(e.target.value); onDateTab('calendar'); }}
              className="h-7 w-full text-[11px]"
            />
          </div>
        </div>

        <div className="border-t border-border/40" />

        {/* Sports filter */}
        <div>
          <button
            onClick={() => setSportExpanded(v => !v)}
            className="flex w-full items-center justify-between px-1 mb-2"
          >
            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
              <Globe className="h-3 w-3" />Sports
            </p>
            {sportExpanded ? <ChevronUp className="h-3 w-3 text-muted-foreground" /> : <ChevronDown className="h-3 w-3 text-muted-foreground" />}
          </button>
          {sportExpanded && (
            <div className="space-y-0.5">
              <button
                onClick={() => onSelectSport(null)}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all',
                  !selectedSportId
                    ? 'bg-primary/10 text-primary font-bold'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
              >
                <span className="flex items-center gap-2">
                  <BarChart2 className="h-3.5 w-3.5" />All Sports
                </span>
                <span className={cn(
                  'text-[10px] font-bold rounded-full px-1.5 py-0.5 min-w-[20px] text-center',
                  !selectedSportId ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'
                )}>{allMatchCount}</span>
              </button>
              {ALL_SPORTS.filter(s => (matchCounts[s.id] || 0) > 0).map(sport => (
                <button
                  key={sport.id}
                  onClick={() => onSelectSport(selectedSportId === sport.id ? null : sport.id)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all',
                    selectedSportId === sport.id
                      ? 'bg-primary/10 text-primary font-bold'
                      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                  )}
                >
                  <span className="flex items-center gap-2">
                    <SportIcon sportSlug={sport.slug} size="sm" />
                    {sport.name}
                  </span>
                  <span className={cn(
                    'text-[10px] font-bold rounded-full px-1.5 py-0.5 min-w-[20px] text-center',
                    selectedSportId === sport.id ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'
                  )}>{matchCounts[sport.id] || 0}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-border/40" />

        {/* Popular leagues */}
        <div>
          <button
            onClick={() => setLeagueExpanded(v => !v)}
            className="flex w-full items-center justify-between px-1 mb-2"
          >
            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
              <Star className="h-3 w-3" />Top Leagues
            </p>
            {leagueExpanded ? <ChevronUp className="h-3 w-3 text-muted-foreground" /> : <ChevronDown className="h-3 w-3 text-muted-foreground" />}
          </button>
          {leagueExpanded && (
            <div className="space-y-0.5">
              <button
                onClick={() => onLeagueFilter('all')}
                className={cn(
                  'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-all',
                  leagueFilter === 'all'
                    ? 'bg-primary/10 text-primary font-bold'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
              >
                <Trophy className="h-3 w-3 shrink-0" />
                All Leagues
              </button>
              {POPULAR_LEAGUES.map(league => (
                <button
                  key={league.slug}
                  onClick={() => onLeagueFilter(leagueFilter === league.slug ? 'all' : league.slug)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-all',
                    leagueFilter === league.slug
                      ? 'bg-primary/10 text-primary font-bold'
                      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                  )}
                >
                  <LeagueFlag countryCode={league.countryCode} size="xs" />
                  <span className="truncate">{league.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Decorative hot matches indicator */}
        <div className="rounded-xl bg-gradient-to-br from-amber-500/10 to-orange-500/5 border border-amber-500/20 p-3">
          <div className="flex items-center gap-2 mb-2">
            <Flame className="h-4 w-4 text-amber-500" />
            <span className="text-xs font-bold text-amber-600">Hot Today</span>
          </div>
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            {liveCount > 0
              ? `${liveCount} match${liveCount !== 1 ? 'es' : ''} live right now. Don't miss the action!`
              : todayCount > 0
              ? `${todayCount} match${todayCount !== 1 ? 'es' : ''} on the slate today.`
              : 'Check back soon for upcoming fixtures.'}
          </p>
          {liveCount > 0 && (
            <div className="mt-2 flex items-center gap-1.5">
              <Zap className="h-3 w-3 text-amber-500" />
              <span className="text-[10px] font-semibold text-amber-600">Updated live every 10s</span>
            </div>
          )}
        </div>

      </div>
    </aside>
  );
}

function buildMatchesUrl(sportId: number | null, tab: DateTab, date: string): string {
  const params = new URLSearchParams();
  const sport = ALL_SPORTS.find(s => s.id === sportId);
  if (sport) params.set('sport', sport.slug);
  if (tab !== 'today') params.set('tab', tab);
  if (tab === 'calendar' && date) params.set('date', date);
  const qs = params.size ? `?${params.toString()}` : '';
  return `/matches${qs}`;
}

function MatchesContent({ initialMatches }: { initialMatches?: Match[] }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [selectedSportId, setSelectedSportId] = useState<number | null>(
    searchParams.get('sport') ? ALL_SPORTS.find(s => s.slug === searchParams.get('sport'))?.id || null : null
  );
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
  const [leagueFilter, setLeagueFilter] = useState(searchParams.get('league') || 'all');
  const [previewMatch, setPreviewMatch] = useState<PreviewMatch | null>(null);

  const [dateTab, setDateTab] = useState<DateTab>(() => {
    const t = searchParams.get('tab');
    if (t === 'upcoming' || t === 'calendar') return t as DateTab;
    return 'today';
  });
  const [calendarDate, setCalendarDate] = useState<string>(
    searchParams.get('date') || toLocalISODate(new Date())
  );

  const handleSelectSport = useCallback((id: number | null) => {
    setSelectedSportId(id);
    setLeagueFilter('all');
    router.replace(buildMatchesUrl(id, dateTab, calendarDate), { scroll: false });
  }, [router, dateTab, calendarDate]);

  const handleDateTab = useCallback((tab: DateTab) => {
    setDateTab(tab);
    router.replace(buildMatchesUrl(selectedSportId, tab, calendarDate), { scroll: false });
  }, [router, selectedSportId, calendarDate]);

  const handleCalendarDate = useCallback((date: string) => {
    setCalendarDate(date);
    router.replace(buildMatchesUrl(selectedSportId, 'calendar', date), { scroll: false });
  }, [router, selectedSportId]);

  // Context-aware status options based on active tab + selected date
  const statusOptions = useMemo(() => {
    const todayKey = toLocalISODate(new Date());
    if (dateTab === 'upcoming') {
      return [
        { value: 'all', label: 'All Upcoming' },
        { value: 'live', label: 'Show Live Too' },
      ];
    }
    if (dateTab === 'calendar') {
      if (calendarDate > todayKey) {
        return [{ value: 'scheduled', label: 'Scheduled Only' }];
      }
      if (calendarDate < todayKey) {
        return [{ value: 'all', label: 'All Results' }];
      }
    }
    return [
      { value: 'all', label: 'All (Live & Today)' },
      { value: 'live', label: 'Live Now' },
      { value: 'scheduled', label: 'Today Scheduled' },
    ];
  }, [dateTab, calendarDate]);

  // Auto-adapt status filter when tab or calendar date changes
  useEffect(() => {
    const todayKey = toLocalISODate(new Date());
    if (dateTab === 'upcoming') {
      setStatusFilter(prev => prev === 'live' ? 'all' : prev);
    } else if (dateTab === 'calendar') {
      if (calendarDate > todayKey) setStatusFilter('scheduled');
      else if (calendarDate < todayKey) setStatusFilter('all');
    }
  }, [dateTab, calendarDate]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sport = ALL_SPORTS.find(s => s.id === selectedSportId);
    const sportName = sport?.name || 'All Sports';
    let tabSuffix = '';
    if (dateTab === 'upcoming') tabSuffix = ' — Upcoming';
    else if (dateTab === 'calendar' && calendarDate) {
      try {
        const d = new Date(calendarDate + 'T12:00:00');
        tabSuffix = ` — ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
      } catch { tabSuffix = ` — ${calendarDate}`; }
    } else {
      tabSuffix = ' — Today';
    }
    if (sport) {
      document.title = `${sportName} Matches${tabSuffix} — Free Tips & Predictions | Betcheza`;
    } else {
      document.title = `All Sports Matches${tabSuffix} — Free Betting Tips | Betcheza`;
    }
  }, [selectedSportId, dateTab, calendarDate]);

  const { matches: swrMatches, isLoading: swrLoading } = useMatches({
    sportId: selectedSportId || undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  });

  // For the Upcoming tab: fetch the full-season fixture list across all top leagues.
  // This covers off-season periods when the rolling 7-day window has no matches.
  const upcomingUrl = dateTab === 'upcoming'
    ? `/api/matches/upcoming${selectedSportId ? `?sportId=${selectedSportId}` : ''}`
    : null;
  const { data: upcomingData, isLoading: upcomingLoading } = useSWR<Match[]>(
    upcomingUrl,
    async (url: string) => { const r = await fetch(url); return r.ok ? r.json() : []; },
    { revalidateOnFocus: false, dedupingInterval: 5 * 60_000 },
  );
  const upcomingMatches: Match[] = upcomingData ?? [];

  const isLoading = dateTab === 'upcoming' ? upcomingLoading : swrLoading;

  // Use SSR-pre-fetched initialMatches only on first render when no sport is
  // selected. When a sport filter is active and SWR returns 0 results, show
  // empty state instead of falling back to all-sports SSR data (which caused
  // the basketball tab to show football matches).
  const matches = dateTab === 'upcoming'
    ? upcomingMatches
    : swrMatches.length > 0
    ? swrMatches
    : (selectedSportId == null ? (initialMatches || []) : []);
  const { matches: swrAllMatches } = useMatches();
  const allMatches = swrAllMatches.length > 0 ? swrAllMatches : (initialMatches || []);
  const stats = useMatchStats();
  // Keep the counters in sync with the list currently on screen. The
  // independent stats request can still be loading while SWR has already
  // supplied cached matches, which briefly made a populated page say
  // "Today 0".
  const displayStats = useMemo(() => {
    if (allMatches.length === 0) return stats;
    const todayKey = toLocalISODate(new Date());
    const tomorrowKey = toLocalISO(1);
    const today = allMatches.filter(m => {
      if (m.status === 'cancelled') return false;
      const kickoff = new Date(m.kickoffTime);
      const key = toLocalISODate(kickoff);
      return key === todayKey || (key === tomorrowKey && kickoff.getHours() < 6);
    }).length;
    const live = allMatches.filter(m => isLiveMatchStatus(m.status)).length;
    const upcoming = allMatches.filter(m =>
      m.status === 'scheduled' && new Date(m.kickoffTime).getTime() > Date.now()
    ).length;
    return { ...stats, total: allMatches.length, today, live, upcoming };
  }, [allMatches, stats]);

  const matchCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    allMatches.forEach(m => { counts[m.sportId] = (counts[m.sportId] || 0) + 1; });
    return counts;
  }, [allMatches]);

  const relevantLeagues = useMemo(() => {
    const matchesToScan = selectedSportId
      ? allMatches.filter(m => m.sportId === selectedSportId)
      : allMatches;

    const seen = new Map<string, { id: number; name: string; slug: string }>();

    matchesToScan.forEach(m => {
      const rawSlug = (m.league as { slug?: string }).slug || '';
      const slug = rawSlug || m.league.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      if (slug && !seen.has(slug)) {
        seen.set(slug, { id: m.league.id, name: m.league.name, slug });
      }
    });

    const staticLeagues = selectedSportId
      ? ALL_LEAGUES.filter(l => l.sportId === selectedSportId)
      : ALL_LEAGUES.slice(0, 20);
    staticLeagues.forEach(l => {
      if (!seen.has(l.slug)) seen.set(l.slug, { id: l.id, name: l.name, slug: l.slug });
    });

    return Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [selectedSportId, allMatches]);

  const filteredMatches = useMemo(() => {
    let result = [...matches];
    const todayKey = toLocalISODate(new Date());
    if (statusFilter !== 'live') {
      if (dateTab === 'today') {
        // Include ALL today's matches — scheduled, live, AND finished.
        // Finished matches from today are today's results; hiding them caused
        // "No matches today" whenever all of the day's games had ended.
        const tomorrowKey = toLocalISO(1);
        result = result.filter(m => {
          if (m.status === 'cancelled') return false;
          const kickoff = new Date(m.kickoffTime);
          const k = toLocalISODate(kickoff);
          // Postponed: only show today's postponed matches (labeled as Postponed)
          if (m.status === 'postponed') return k === todayKey;
          if (k === todayKey) return true;
          // Include early-morning next-day matches (before 06:00 local time) —
          // e.g. a 22:00 UTC / 01:00 EAT kickoff is still "tonight" for EAT users.
          return k === tomorrowKey && kickoff.getHours() < 6;
        });
      } else if (dateTab === 'upcoming') {
        // The /api/matches/upcoming endpoint already returns only future scheduled
        // matches — no additional date/status filter needed here.
        // Just remove cancelled/postponed as a safety net.
        result = result.filter(m =>
          m.status !== 'cancelled' && m.status !== 'postponed'
        );
      } else if (dateTab === 'calendar' && calendarDate) {
        // Calendar: show all statuses for the selected date (past dates show results)
        // Include postponed matches for the selected date (labeled as Postponed)
        result = result.filter(m =>
          m.status !== 'cancelled' &&
          toLocalISODate(new Date(m.kickoffTime)) === calendarDate
        );
      }
    } else {
      // Live filter: keep only live matches
      result = result.filter(m => isLiveMatchStatus(m.status));
    }
    void getBrowserTimezone(); void isTodayTz;
    if (leagueFilter !== 'all') {
      const league = ALL_LEAGUES.find(l => l.slug === leagueFilter);
      if (league) {
        result = result.filter(m => m.leagueId === league.id);
      } else {
        result = result.filter(m =>
          (m.league as { slug?: string }).slug === leagueFilter
        );
      }
    }
    if (search) {
      const lo = search.toLowerCase();
      result = result.filter(m =>
        m.homeTeam.name.toLowerCase().includes(lo) ||
        m.awayTeam.name.toLowerCase().includes(lo) ||
        m.league.name.toLowerCase().includes(lo)
      );
    }
    return result;
  }, [matches, leagueFilter, search, dateTab, calendarDate, statusFilter]);

  const PAGE_SIZE = 40;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [search, statusFilter, leagueFilter, selectedSportId, dateTab, calendarDate]);

  const visibleMatches = useMemo(() => filteredMatches.slice(0, visibleCount), [filteredMatches, visibleCount]);
  const hasMore = visibleCount < filteredMatches.length;

  useEffect(() => {
    if (!hasMore) return;
    const node = sentinelRef.current;
    if (!node) return;
    const obs = new IntersectionObserver(
      (entries) => { if (entries.some(e => e.isIntersecting)) setVisibleCount(c => Math.min(c + PAGE_SIZE, filteredMatches.length)); },
      { rootMargin: '400px 0px' },
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [hasMore, filteredMatches.length]);

  const groupedMatches = useMemo(() => {
    const groups = new Map<string, { sport: Match['sport']; league: Match['league']; matches: Match[] }>();
    visibleMatches.forEach(match => {
      const key = `${match.sport.id}-${match.league.id}-${match.league.name}`;
      const existing = groups.get(key);
      if (existing) existing.matches.push(match);
      else groups.set(key, { sport: match.sport, league: match.league, matches: [match] });
    });
    return Array.from(groups.entries()).map(([key, group]) => ({ key, sport: group.sport, league: group.league, matches: group.matches }));
  }, [visibleMatches]);

  return (
    <div className="light-scope min-h-screen bg-[#eef4ff] pb-10">

      {/* ── Header band (no hero image) ── */}
      <div
        style={{ background: 'linear-gradient(115deg,#0b2450 0%,#123a86 55%,#0a1f45 100%)' }}
        className="relative overflow-hidden text-white"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_120%_at_85%_-20%,rgba(59,130,246,0.35),transparent_60%)]"
        />
        <div className="relative mx-auto max-w-7xl px-3 pb-4 pt-4 sm:px-4 sm:pt-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="flex items-center gap-2 text-[22px] font-black tracking-tight sm:text-2xl md:text-3xl">
                <span aria-hidden="true">{selectedSportId ? getSportIcon(ALL_SPORTS.find(s => s.id === selectedSportId)?.slug || '') : '🏆'}</span>
                {(() => {
                  const sport = ALL_SPORTS.find(s => s.id === selectedSportId);
                  return sport ? `${sport.name} Matches` : 'All Matches';
                })()}
              </h1>
              <p className="mt-1 text-[12px] font-medium text-blue-100/85 sm:text-sm">
                {dateTab === 'upcoming'
                  ? 'Upcoming Fixtures, Predictions & Tips'
                  : dateTab === 'calendar' && calendarDate
                  ? `Fixtures on ${new Date(calendarDate + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}`
                  : "Today's Fixtures, "}
                <span className="font-bold text-amber-300">Predictions & Tips</span>
              </p>
            </div>
            <div className="flex w-full gap-1.5 sm:w-auto">
              <button
                onClick={() => setStatusFilter(statusFilter === 'live' ? 'all' : 'live')}
                className={cn(
                  'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-[11px] font-bold transition-colors sm:flex-none',
                  statusFilter === 'live'
                    ? 'border-rose-300 bg-rose-500 text-white'
                    : 'border-white/25 bg-white/10 text-white hover:bg-white/20',
                )}
              >
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-300 opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-rose-400" />
                </span>
                {displayStats.live} Live
              </button>
              <span className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 text-[11px] font-bold text-white sm:flex-none">
                <Clock className="h-3 w-3" />
                {dateTab === 'upcoming' ? `${displayStats.upcoming} Upcoming` : `${displayStats.today} Today`}
              </span>
            </div>
          </div>
        </div>

        {/* Sport tabs strip */}
        <div className="border-t border-white/10 bg-[#0d2a5c]">
          <div className="mx-auto max-w-7xl px-4 py-2">
            <SportsFilter
              selectedSportId={selectedSportId}
              onSelectSport={handleSelectSport}
              matchCounts={matchCounts}
              dark
            />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-3 py-4 sm:px-4">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_292px]">
          <div className="min-w-0">

            {/* ── Today's Matches card ── */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5 sm:px-4">
                <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-[#0b1e46]">
                  <Calendar className="h-4 w-4 text-[#1d4ed8]" />
                  {dateTab === 'upcoming' ? 'Upcoming Matches' : "Today's Matches"}
                </h2>
                <div className="-mx-1 flex w-full flex-nowrap items-center gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
                  {Array.from({ length: 4 }, (_, i) => {
                    const d = new Date();
                    d.setDate(d.getDate() + i);
                    const iso = toLocalISODate(d);
                    const active = (i === 0 && dateTab === 'today') || (dateTab === 'calendar' && calendarDate === iso);
                    return (
                      <button
                        key={iso}
                        onClick={() => {
                          if (i === 0) { handleDateTab('today'); return; }
                          handleDateTab('calendar');
                          handleCalendarDate(iso);
                        }}
                        className={cn(
                          'rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors',
                          active ? 'bg-[#1d4ed8] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                        )}
                      >
                        {i === 0 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                      </button>
                    );
                  })}
                  <button
                    onClick={() => handleDateTab('upcoming')}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors',
                      dateTab === 'upcoming' ? 'bg-[#1d4ed8] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                    )}
                  >
                    All Dates
                  </button>
                </div>
              </div>

              {/* Filters */}
              <div className="border-b border-slate-100 bg-slate-50/60 px-3 py-2.5 sm:px-4">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                  <div className="relative col-span-2 min-w-0 sm:max-w-[240px] sm:flex-1">
                    <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      aria-label="Search teams or leagues"
                      placeholder="Search teams, leagues..."
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-7 text-[12px] text-[#0b1e46] placeholder:text-slate-400 focus:border-[#1d4ed8] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/15 sm:h-8"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="Clear search"
                        className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Match status"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-[12px] font-medium text-slate-600 focus:border-[#1d4ed8] focus:outline-none sm:h-8 sm:w-auto"
                  >
                    {statusOptions.map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                  <select
                    value={leagueFilter}
                    onChange={(e) => setLeagueFilter(e.target.value)}
                    aria-label="League"
                    className="h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 text-[12px] font-medium text-slate-600 focus:border-[#1d4ed8] focus:outline-none sm:h-8 sm:max-w-[170px] sm:w-auto"
                  >
                    <option value="all">All Leagues</option>
                    {relevantLeagues.map(league => (
                      <option key={league.id} value={league.slug}>{league.name}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={calendarDate}
                    onChange={(e) => { handleCalendarDate(e.target.value); handleDateTab('calendar'); }}
                    aria-label="Match date"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 focus:border-[#1d4ed8] focus:outline-none sm:h-8 sm:w-auto"
                  />
                  <button
                    onClick={() => { setSearch(''); setStatusFilter('all'); setLeagueFilter('all'); setSelectedSportId(null); handleDateTab('today'); }}
                    className="col-span-2 flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-500 hover:bg-slate-100 sm:col-span-1 sm:h-8"
                  >
                    <ListFilter className="h-3.5 w-3.5" />Clear all
                  </button>
                </div>

                {/* Active filter chips — tap one to remove it. */}
                {(() => {
                  const chips: Array<{ key: string; label: string; clear: () => void }> = [];
                  if (selectedSportId) {
                    const sport = ALL_SPORTS.find(s => s.id === selectedSportId);
                    if (sport) chips.push({ key: 'sport', label: `${getSportIcon(sport.slug)} ${sport.name}`, clear: () => handleSelectSport(null) });
                  }
                  if (leagueFilter !== 'all') {
                    const league = ALL_LEAGUES.find(l => l.slug === leagueFilter);
                    chips.push({ key: 'league', label: league?.name || leagueFilter, clear: () => setLeagueFilter('all') });
                  }
                  if (statusFilter !== 'all') {
                    const option = statusOptions.find(o => o.value === statusFilter);
                    chips.push({ key: 'status', label: option?.label || statusFilter, clear: () => setStatusFilter('all') });
                  }
                  if (dateTab === 'calendar') {
                    chips.push({
                      key: 'date',
                      label: new Date(calendarDate + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
                      clear: () => handleDateTab('today'),
                    });
                  }
                  if (search.trim()) {
                    chips.push({ key: 'search', label: `“${search.trim()}”`, clear: () => setSearch('') });
                  }
                  if (!chips.length) return null;
                  return (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Filters</span>
                      {chips.map(chip => (
                        <button
                          key={chip.key}
                          type="button"
                          onClick={chip.clear}
                          className="inline-flex max-w-[180px] items-center gap-1 rounded-full border border-[#c7d9f8] bg-white py-0.5 pl-2 pr-1 text-[10.5px] font-semibold text-[#1d4ed8] hover:bg-[#eff5ff]"
                        >
                          <span className="truncate">{chip.label}</span>
                          <X className="h-3 w-3 shrink-0 opacity-60" />
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>

              <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 sm:px-4">
                {filteredMatches.length} match{filteredMatches.length !== 1 ? 'es' : ''} found
                {statusFilter === 'live' && <span className="ml-2 text-rose-500">• updating every 10s</span>}
              </div>

              {(dateTab === 'upcoming' ? upcomingLoading : (swrLoading && allMatches.length === 0)) ? (
                <div className="flex h-64 items-center justify-center"><Spinner className="h-8 w-8" /></div>
              ) : filteredMatches.length > 0 ? (
                <div>
                  {groupedMatches.map(({ key, sport, league, matches: leagueMatches }) => {
                    const _knownL = ALL_LEAGUES.find(l => l.id === league.id);
                    const leagueSlug = _knownL?.slug
                      || resolveLeagueSlug((league as { slug?: string }).slug || '')
                      || league.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
                    const leagueHref = _knownL
                      ? `/leagues/${leagueSlug}`
                      : `/leagues/${leagueSlug}?sport=${sport.slug}`;
                    return (
                      <div key={key} className="border-t border-slate-100 first:border-t-0">
                        <div className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-1.5 sm:px-4">
                          <Link href={leagueHref} className="group flex min-w-0 items-center gap-1.5">
                            <LeagueLogo leagueName={league.name} leagueId={league.id} size="xs" className="rounded-sm" />
                            <span className="truncate text-[11px] font-bold text-[#0b1e46] group-hover:text-[#1d4ed8]">
                              {league.name}
                            </span>
                            <span className="hidden shrink-0 text-[10px] text-slate-400 sm:inline">– {league.country}</span>
                          </Link>
                          <Link
                            href={leagueHref}
                            className="flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-[#1d4ed8] hover:underline"
                          >
                            View League Fixtures
                            <ChevronRight className="h-3 w-3" />
                          </Link>
                        </div>
                        {leagueMatches.map(match => (
                          <MatchRowLight
                            key={match.id}
                            match={match}
                            timezone={getBrowserTimezone()}
                            onPreview={(m) => setPreviewMatch(m as PreviewMatch)}
                          />
                        ))}
                      </div>
                    );
                  })}
                  {hasMore ? (
                    <div ref={sentinelRef} className="flex items-center justify-center gap-2 py-4 text-[11px] text-slate-400">
                      <Spinner className="h-4 w-4" />
                      <span>Loading more… ({visibleCount} of {filteredMatches.length})</span>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="p-10 text-center">
                  <Calendar className="mx-auto h-9 w-9 text-slate-300" />
                  <h3 className="mt-2 text-sm font-bold text-[#0b1e46]">No matches found</h3>
                  <p className="mt-1 text-xs text-slate-500">Try another date or clear the filters.</p>
                  <button
                    className="mt-3 rounded-md bg-[#1d4ed8] px-3 py-1.5 text-xs font-bold text-white"
                    onClick={() => { setSearch(''); setStatusFilter('all'); setLeagueFilter('all'); setSelectedSportId(null); }}
                  >
                    Clear Filters
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* ── Right rail ── */}
          <aside className="hidden space-y-3 xl:block">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2.5">
                <Trophy className="h-4 w-4 text-amber-500" />
                <h3 className="text-[13px] font-extrabold text-[#0b1e46]">Popular Leagues</h3>
              </div>
              <ul className="p-1.5">
                {POPULAR_LEAGUES.map((league) => (
                  <li key={league.slug}>
                    <Link
                      href={`/leagues/${league.slug}`}
                      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1d4ed8]"
                    >
                      <LeagueLogo leagueName={league.name} size="xs" className="rounded-sm" />
                      <span className="truncate">{league.name}</span>
                      <ChevronRight className="ml-auto h-3 w-3 shrink-0 text-slate-300" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div
              className="overflow-hidden rounded-xl p-4 text-white shadow-sm"
              style={{ background: 'linear-gradient(135deg,#0b2450 0%,#123a86 100%)' }}
            >
              <h3 className="text-base font-black leading-tight">
                Win Big with <span className="text-amber-300">Betcheza!</span>
              </h3>
              <p className="mt-1.5 text-[11px] leading-snug text-blue-100/80">
                AI picks, expert tips and live odds in one place.
              </p>
              <Link
                href="/tips"
                className="mt-3 inline-flex items-center gap-1 rounded-md bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-[#0b2450] hover:bg-amber-300"
              >
                View Today&apos;s Tips
                <ChevronRight className="h-3 w-3" />
              </Link>
            </div>

          </aside>
        </div>

        {/* Bottom promo strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[#0b1e46]">
            <span className="flex items-center gap-2 text-[12px] font-bold"><TrendingUp className="h-4 w-4 text-[#1d4ed8]" />Expert Analysis &amp; Stats</span>
            <span className="flex items-center gap-2 text-[12px] font-bold"><Trophy className="h-4 w-4 text-[#1d4ed8]" />Winning Tips Daily</span>
            <span className="flex items-center gap-2 text-[12px] font-bold"><Star className="h-4 w-4 text-[#1d4ed8]" />Trusted by Millions</span>
          </div>
          <Link href="/register" className="rounded-lg bg-amber-400 px-4 py-2 text-[12px] font-extrabold text-[#0b2450] hover:bg-amber-300">
            Join Now
          </Link>
        </div>
      </div>

      <MatchPreviewDialog
        match={previewMatch}
        timezone={getBrowserTimezone()}
        sportSlug={previewMatch?.sport?.slug}
        onClose={() => setPreviewMatch(null)}
      />
    </div>
  );
}

export default function MatchesClientPage({ initialMatches }: { initialMatches?: Match[] }) {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center"><Spinner className="h-8 w-8" /></div>}>
      <MatchesContent initialMatches={initialMatches} />
    </Suspense>
  );
}
