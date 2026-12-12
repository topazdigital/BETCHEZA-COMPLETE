'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Calendar, Radio, Trophy, MessageCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import useSWR from 'swr';

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
  badge?: boolean;
}

const navItems: NavItem[] = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/live', label: 'Live', icon: Radio, badge: true },
  { href: '/matches', label: 'Matches', icon: Calendar },
  { href: '/feed', label: 'Feed', icon: MessageCircle },
  { href: '/leaderboard', label: 'Ranks', icon: Trophy },
];

const fetcher = (url: string) => fetch(url).then(res => res.json());

export function BottomNav() {
  const pathname = usePathname();

  // Fetch live match count from the live-only endpoint (separate SWR key so it
  // doesn't conflict with the array-typed cache used by useLiveMatches / useMatchStats).
  const { data } = useSWR<{ stats?: { live?: number }; matches?: Array<{ status: string }> }>(
    '/api/matches?status=live',
    fetcher,
    { refreshInterval: 30000, revalidateOnFocus: false }
  );

  // Prefer the server-computed stats count; fall back to counting returned matches.
  const liveStatuses = new Set(['live', 'halftime', 'extra_time', 'penalties']);
  const liveCount =
    data?.stats?.live ??
    (data?.matches?.filter(m => liveStatuses.has(m.status)).length ?? 0);

  // Don't show on admin pages or auth pages
  if (pathname.startsWith('/admin') || pathname.startsWith('/login') || pathname.startsWith('/register')) {
    return null;
  }

  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-50 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
    >
      <div className="mx-auto flex h-14 max-w-md items-stretch rounded-2xl border border-slate-200/80 bg-white/95 px-1 shadow-[0_8px_28px_rgba(11,30,70,0.18)] backdrop-blur">
        {navItems.map((item) => {
          const isActive = pathname === item.href ||
            (item.href !== '/' && pathname.startsWith(item.href));
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'group relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors',
                isActive ? 'text-[#1d4ed8]' : 'text-slate-500 active:text-[#0b1e46]'
              )}
            >
              {isActive && (
                <span className="absolute top-0 h-[3px] w-6 rounded-full bg-[#1d4ed8]" />
              )}
              <span
                className={cn(
                  'relative flex h-7 w-10 items-center justify-center rounded-lg transition-colors',
                  isActive ? 'bg-[#eaf1fe]' : 'group-active:bg-slate-100'
                )}
              >
                <Icon className={cn('h-[18px] w-[18px]', isActive ? 'stroke-[2.4]' : 'stroke-[1.9]')} />
                {item.badge && liveCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full border border-white bg-rose-500 px-1 text-[9px] font-bold leading-none text-white">
                    {liveCount > 9 ? '9+' : liveCount}
                  </span>
                )}
              </span>
              <span className={cn('text-[10px] leading-none', isActive ? 'font-bold' : 'font-semibold')}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
