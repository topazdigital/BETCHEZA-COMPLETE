'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import useSWR, { useSWRConfig } from 'swr';
import {
  Flame,
  TrendingUp,
  Clock,
  ChevronRight,
  Trophy,
  Target,
  Users,
  Shield,
  ShieldCheck,
  Medal,
  CalendarDays,
} from 'lucide-react';
const BetchezaBackBanner = dynamic(
  () => import('@/components/home/betcheza-back-banner').then(m => ({ default: m.BetchezaBackBanner })),
  { ssr: false }
);
import { SportsFilter } from '@/components/sports/sports-filter';
import {
  HomeTopMatchesCard,
  HomeTopTipstersCard,
  CompetitionsCard,
} from '@/components/home/home-top-cards';
import {
  LatestTipsCard,
  AiPredictorCard,
  ExploreMoreBanner,
  SportsStatsCard,
  TopCompetitionsCard,
  StayUpdatedCard,
} from '@/components/home/home-mockup-sections';
import type { CompetitionItem } from '@/components/home/home-mockup-sections';
import { TeamLogo } from '@/components/ui/team-logo';
const MatchCardNew = dynamic(
  () => import('@/components/matches/match-card-new').then(m => ({ default: m.MatchCardNew })),
  { ssr: false, loading: () => <div className="rounded-xl border border-border bg-card/60 animate-pulse" style={{ height: '76px' }} /> }
);
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useMatches, useLiveMatches, useMatchStats } from '@/lib/hooks/use-matches';
import type { Match } from '@/lib/hooks/use-matches';
import { cn } from '@/lib/utils';
import { MyTipsPanel, useFavoritedTips } from '@/components/home/favorited-tips-panel';
import { useAuthModal } from '@/contexts/auth-modal-context';
import { useAuth } from '@/contexts/auth-context';
import { HomeHero } from '@/components/home/home-hero';
import { matchToSlug } from '@/lib/utils/match-url';
import { tipsterHref } from '@/lib/utils/slug';
import { rankTopMatches, hasTopFixture, isTopFixture } from '@/lib/utils/match-priority';
import { StrategyPromo } from '@/components/home/strategy-promo';

const PanelSkeleton = () => (
  <div className="space-y-2 p-1">
    {[1,2,3].map(i => (
      <div key={i} className="h-16 rounded-xl bg-muted/50 animate-pulse" />
    ))}
  </div>
);

const BestBetsPanel = dynamic(
  () => import('@/components/home/best-bets-panel').then(m => ({ default: m.BestBetsPanel })),
  { ssr: false, loading: () => <PanelSkeleton /> }
);
const FavoritedTipsPanel = dynamic(
  () => import('@/components/home/favorited-tips-panel').then(m => ({ default: m.FavoritedTipsPanel })),
  { ssr: false, loading: () => <PanelSkeleton /> }
);
const NewsletterSection = dynamic(
  () => import('@/components/sections/newsletter').then(m => ({ default: m.NewsletterSection })),
  { ssr: false, loading: () => <div className="h-24 rounded-xl bg-muted/30 animate-pulse" /> }
);
const LiveSidePanel = dynamic(
  () => import('@/components/home/live-side-panel').then(m => ({ default: m.LiveSidePanel })),
  { ssr: false, loading: () => <div className="h-32 rounded-xl bg-muted/30 animate-pulse" /> }
);
const SidebarBanners = dynamic(
  () => import('@/components/home/sidebar-banners').then(m => ({ default: m.SidebarBanners })),
  { ssr: false }
);
const MobileBannerStrip = dynamic(
  () => import('@/components/home/sidebar-banners').then(m => ({ default: m.MobileBannerStrip })),
  { ssr: false }
);
const AdsterraNativeBanner = dynamic(
  () => import('@/components/ads/adsterra-native-banner').then(m => ({ default: m.AdsterraNativeBanner })),
  { ssr: false }
);

interface ApiTipster {
  id: number;
  username: string;
  displayName?: string;
  winRate: number;
  streak: number;
  roi: number;
  totalTips: number;
  avatar?: string | null;
}

interface TipsterOfWeekData {
  tipster: {
    id: number;
    username: string;
    displayName: string;
    avatar: string | null;
    bio: string | null;
    winRate: number;
    roi: number;
    streak: number;
    wonTips: number;
    lostTips: number;
    totalTips: number;
    isPro: boolean;
    verified: boolean;
    countryCode: string | null;
    href: string;
  } | null;
  weeklyWon: number;
  weeklyLost: number;
  weeklyTotal: number;
  weeklyWinRate: number;
  isWeekly: boolean;
  performanceVerified: boolean;
}

const homeFetcher = (url: string) => fetch(url).then((r) => r.json());

// Test fixtures: shown only when no real matches arrive, so the matches area
// can be checked visually. Remove TEST_MATCHES to hide them.
const TEST_MATCHES: Match[] = [
  {
    id: 'test-1',
    sportId: 1,
    leagueId: 9022,
    homeTeam: { id: 101, name: 'Gor Mahia', shortName: 'GOR' },
    awayTeam: { id: 102, name: 'AFC Leopards', shortName: 'AFC' },
    kickoffTime: new Date(Date.now() + 2 * 60 * 60 * 1000),
    status: 'scheduled',
    homeScore: null,
    awayScore: null,
    league: { id: 9022, name: 'Test Match', country: 'Kenya', countryCode: 'KE', tier: 1 },
    sport: { id: 1, name: 'Football', slug: 'football', icon: '\u26bd' },
    odds: { home: 2.1, draw: 3.2, away: 3.4 },
    tipsCount: 0,
  },
  {
    id: 'test-2',
    sportId: 1,
    leagueId: 9022,
    homeTeam: { id: 103, name: 'Tusker FC', shortName: 'TUS' },
    awayTeam: { id: 104, name: 'Bandari FC', shortName: 'BAN' },
    kickoffTime: new Date(Date.now() + 4 * 60 * 60 * 1000),
    status: 'scheduled',
    homeScore: null,
    awayScore: null,
    league: { id: 9022, name: 'Test Match', country: 'Kenya', countryCode: 'KE', tier: 1 },
    sport: { id: 1, name: 'Football', slug: 'football', icon: '\u26bd' },
    odds: { home: 1.85, draw: 3.1, away: 4.2 },
    tipsCount: 0,
  },
  {
    id: 'test-3',
    sportId: 2,
    leagueId: 9022,
    homeTeam: { id: 105, name: 'Kenya Police', shortName: 'KPL' },
    awayTeam: { id: 106, name: 'KCB', shortName: 'KCB' },
    kickoffTime: new Date(Date.now() + 6 * 60 * 60 * 1000),
    status: 'scheduled',
    homeScore: null,
    awayScore: null,
    league: { id: 9022, name: 'Test Match', country: 'Kenya', countryCode: 'KE', tier: 1 },
    sport: { id: 1, name: 'Football', slug: 'football', icon: '\u26bd' },
    odds: { home: 2.45, draw: 2.95, away: 2.8 },
    tipsCount: 0,
  },
];

export default function HomePageContent({ initialHomeData }: { initialHomeData?: Record<string, unknown> | null }) {
  const [selectedSportId, setSelectedSportId] = useState<number | null>(null);
  const [isIdle, setIsIdle] = useState(false);
  const { open: openAuthModal } = useAuthModal();
  const { user, isAuthenticated } = useAuth();
  const { mutate } = useSWRConfig();

  useEffect(() => {
    const w = window as any;
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => setIsIdle(true), { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(() => setIsIdle(true), 300);
    return () => clearTimeout(t);
  }, []);

  // ── Single consolidated fetch: replaces 5 separate API calls ──────────────
  const { data: homeData } = useSWR('/api/home', homeFetcher, {
    revalidateOnFocus: true,
    // Refresh every 90 s so newly-warmed caches (post cold-start) surface quickly.
    // Previously 5 min — with the non-blocking cold-start fix the server always
    // responds in < 500 ms so frequent polling is cheap.
    dedupingInterval: 30_000,
    refreshInterval: 90_000,
    fallbackData: initialHomeData ?? undefined,
    onSuccess(data) {
      // Only seed caches that aren't already independently fetched by child hooks.
      // Do NOT seed /api/matches — the layout's useMatchStats fetches it with a
      // different key shape; seeding with wrong data causes .filter() errors.
      if (data?.featured) mutate('/api/featured', data.featured, false);
    },
  });

  const topTipsters: ApiTipster[] = homeData?.topTipsters?.tipsters ?? [];
  const totwData: TipsterOfWeekData | undefined = homeData?.tipsterOfWeek ?? undefined;

  const { matches, isLoading } = useMatches(
    selectedSportId ? { sportId: selectedSportId } : undefined
  );
  const { matches: liveMatches } = useLiveMatches();
  const { items: favoritedTips } = useFavoritedTips();
  // When live action is sparse (1-3 games) we mix featured tips into the live
  // marquee row instead of showing them in a separate panel below.
  const liveRowTips = liveMatches.length > 0 && liveMatches.length <= 3
    ? favoritedTips
    : [];
  const stats = useMatchStats();

  // Calculate match counts per sport from the UNFILTERED list.
  const matchCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    matches.forEach(m => {
      counts[m.sportId] = (counts[m.sportId] || 0) + 1;
    });
    return counts;
  }, [matches]);

  // Get upcoming matches for TODAY only — sorted by kickoff time ascending (soonest first).
  // Excludes anything whose kickoff is in the past or on a different day.
  const upcomingMatches = useMemo(() => {
    const now = Date.now();
    const todayStr = new Date().toDateString();
    const todayMatches = matches
      .filter(m => {
        if (m.status !== 'scheduled') return false;
        const ko = new Date(m.kickoffTime);
        if (ko.toDateString() !== todayStr) return false; // must be today
        if (ko.getTime() <= now) return false; // must be in the future
        return true;
      })
      .sort((a, b) => new Date(a.kickoffTime).getTime() - new Date(b.kickoffTime).getTime())
      .slice(0, 12);

    // If no more matches today, fall back to the next available day's soonest 12
    if (todayMatches.length > 0) return todayMatches;
    return matches
      .filter(m => m.status === 'scheduled' && new Date(m.kickoffTime).getTime() > now)
      .sort((a, b) => new Date(a.kickoffTime).getTime() - new Date(b.kickoffTime).getTime())
      .slice(0, 12);
  }, [matches]);

  // Today's matches: latest matches across all sports, ordered by kickoff
  // time ascending. Once a match has kicked off (or finished) it disappears
  // from this section — live matches have their own dedicated row above, and
  // finished ones move to /results. A 2-minute grace window catches matches
  // that haven't had their status flipped to "live" yet.
  const todayMatches = useMemo(() => {
    const today = new Date().toDateString();
    const liveStatuses = new Set([
      'live', 'in_progress', 'halftime', 'extra_time', 'penalties',
      'finished', 'final', 'ft', 'ended', 'postponed', 'cancelled',
    ]);
    const cutoff = Date.now() - 2 * 60 * 1000;
    return matches
      .filter(m => {
        if (new Date(m.kickoffTime).toDateString() !== today) return false;
        if (liveStatuses.has(m.status)) return false;
        // Hide anything whose kickoff time is already in the past.
        if (new Date(m.kickoffTime).getTime() <= cutoff) return false;
        return true;
      })
      .sort((a, b) =>
        new Date(a.kickoffTime).getTime() - new Date(b.kickoffTime).getTime(),
      )
      .slice(0, 40);
  }, [matches]);

  // Group upcoming by sport for variety display
  const upcomingBySport = useMemo(() => {
    const groups: Record<string, typeof matches> = {};
    upcomingMatches.forEach(m => {
      if (!groups[m.sport.name]) groups[m.sport.name] = [];
      if (groups[m.sport.name].length < 4) {
        groups[m.sport.name].push(m);
      }
    });
    return groups;
  }, [upcomingMatches]);
  const competitionLeagues = useMemo<CompetitionItem[]>(() => {
    const seen = new Map<number, CompetitionItem>();
    for (const m of matches) {
      if (!m.league || seen.has(m.league.id)) continue;
      seen.set(m.league.id, {
        id: m.league.id,
        name: m.league.name,
        country: m.league.country,
        countryCode: m.league.countryCode,
        slug: m.league.slug,
      });
      if (seen.size >= 4) break;
    }
    return [...seen.values()];
  }, [matches]);

  const isTestData = todayMatches.length === 0 && upcomingMatches.length === 0;

  // "Today's Top Matches" always leads with the big clubs and the big
  // competitions. On a quiet day (no elite fixture) we show the NEXT big
  // games instead of a list of small leagues, so the card is never weak.
  const rankPool = todayMatches.length > 0 ? todayMatches : upcomingMatches;
  const rankedToday = useMemo(() => rankTopMatches(rankPool, 3), [rankPool]);
  const nextBigMatches = useMemo(
    () => rankTopMatches(upcomingMatches.filter(isTopFixture), 3),
    [upcomingMatches],
  );
  const quietDay =
    rankedToday.length > 0 && !hasTopFixture(rankedToday) && nextBigMatches.length > 0;
  const cardMatches: Match[] =
    quietDay
      ? nextBigMatches
      : rankedToday.length > 0
        ? rankedToday
        : upcomingMatches.length > 0
          ? upcomingMatches
          : TEST_MATCHES;
  const tipSource = cardMatches.length > 0 ? cardMatches : TEST_MATCHES;

  return (
    <div className="min-h-screen bg-[#081a3d] pb-10">
      <HomeHero
        liveMatches={liveMatches}
        featuredMatches={upcomingMatches.slice(0, 3)}
        isLoading={isLoading}
        stats={stats}
        isAuthenticated={isAuthenticated}
        welcomeName={user?.displayName || user?.username}
        onRegister={() => openAuthModal('register')}
      />

      {/* Sport filter bar */}
      <div className="mx-auto mt-3 flex w-full max-w-7xl items-center gap-2 px-3 sm:px-4">
        <div className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0d2149] p-1.5">
          <SportsFilter
            selectedSportId={selectedSportId}
            onSelectSport={setSelectedSportId}
            matchCounts={matchCounts}
            dark
          />
        </div>
        <Link
          href="/tips"
          className="hidden shrink-0 items-center gap-2 rounded-xl bg-[#1d4ed8] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#1e40af] md:flex"
        >
          <CalendarDays className="h-4 w-4" />
          Today&apos;s Tips
        </Link>
      </div>

      <div className="mx-auto mt-4 w-full max-w-7xl space-y-4 px-3 sm:px-4">
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <HomeTopMatchesCard
              matches={cardMatches}
              isLoading={isLoading}
              isTest={isTestData}
              mode={quietDay ? 'watchlist' : 'today'}
            />
          </div>
          <div className="lg:col-span-4">
            <HomeTopTipstersCard tipsters={topTipsters} />
          </div>
          <div className="lg:col-span-3">
            <CompetitionsCard />
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <LatestTipsCard matches={tipSource} />
          <AiPredictorCard />
        </div>

        <ExploreMoreBanner />

        <div className="grid gap-4 lg:grid-cols-3">
          <SportsStatsCard match={cardMatches[0]} />
          <TopCompetitionsCard leagues={competitionLeagues} />
          <StayUpdatedCard />
        </div>
      </div>
    </div>
  );
}
