"use client"

import { useState } from "react"
import { CurrencyProvider } from "@/contexts/currency-context"
import { useSiteSettings } from "@/lib/hooks/use-site-settings"
import dynamicImport from "next/dynamic"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Home, Calendar, Trophy, Users, BarChart3, Radio, Bookmark,
  Menu, X, LogIn, LogOut, ChevronDown, Search,
  Star, Wallet, User, Sparkles, UserPlus, MessageSquare, Settings, Swords, TrendingUp, BookOpen, Megaphone, Briefcase, Plane,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { useAuth } from "@/contexts/auth-context"
import { useAuthModal } from "@/contexts/auth-modal-context"
import { ThemeToggle } from "@/components/theme-toggle"
import { BottomNav } from "@/components/layout/bottom-nav"
import { Footer } from "@/components/layout/footer"
import { WhatsAppMarkIcon } from "@/components/home/whatsapp-community-cta"

const WHATSAPP_GROUP_URL =
  'https://chat.whatsapp.com/CiQQ3J6o0A4E8eXZ4Y9QaN?s=cl&p=a&mlu=4';

const NotificationBell = dynamicImport(
  () => import("@/components/notifications/notification-bell").then(m => ({ default: m.NotificationBell })),
  { ssr: false, loading: () => <div className="h-8 w-8" /> }
)
const CookieBanner = dynamicImport(
  () => import("@/components/layout/cookie-banner").then(m => ({ default: m.CookieBanner })),
  { ssr: false }
)
const LiveScoreboardWidget = dynamicImport(
  () => import("@/components/live/live-scoreboard-widget").then(m => ({ default: m.LiveScoreboardWidget })),
  { ssr: false }
)
const SocialOnboardingModal = dynamicImport(
  () => import("@/components/auth/social-onboarding-modal").then(m => ({ default: m.SocialOnboardingModal })),
  { ssr: false }
)
const PushPromptBanner = dynamicImport(
  () => import("@/components/notifications/push-prompt-banner").then(m => ({ default: m.PushPromptBanner })),
  { ssr: false }
)
const WelcomeModal = dynamicImport(
  () => import("@/components/auth/welcome-modal").then(m => ({ default: m.WelcomeModal })),
  { ssr: false }
)
const HeaderSearch = dynamicImport(
  () => import("@/components/layout/header-search").then(m => ({ default: m.HeaderSearch })),
  { ssr: false, loading: () => <div className="h-8 w-full rounded-md bg-muted/50 animate-pulse" /> }
)
const SupportChatWidget = dynamicImport(
  () => import("@/components/support/chat-widget").then(m => ({ default: m.SupportChatWidget })),
  { ssr: false }
)

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
  badgeKey?: 'live' | 'today';
  hot?: boolean;
}

// Top bar links, matching the mockup.
const PRIMARY_NAV: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/tips", label: "Today's Tips", icon: Bookmark },
  { href: "/matches", label: "Matches", icon: Calendar, badgeKey: 'today' },
  { href: "/tipsters", label: "Tipsters", icon: Users },
  { href: "/stats", label: "Statistics", icon: BarChart3 },
  { href: "/competitions", label: "Competitions", icon: Trophy },
];

// Everything else lives in the "More" menu so no feature is lost.
const MORE_NAV: NavItem[] = [
  { href: "/live", label: "Live Scores", icon: Radio },
  { href: "/predictor", label: "AI Predictor", icon: Sparkles },
  { href: "/feed", label: "Community Feed", icon: MessageSquare },
  { href: "/strategy", label: "3 Daily Odds Strategy", icon: TrendingUp, hot: true },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { href: "/specials", label: "Betting Markets", icon: Star },
  { href: "/betting-academy", label: "Betting Academy", icon: BookOpen },
  { href: "/jackpots", label: "Jackpots", icon: Trophy },
  { href: "/aviator", label: "Aviator", icon: Plane },
  { href: "/challenges", label: "Challenges", icon: Swords },
  { href: "/results", label: "Results", icon: BarChart3 },
  { href: "/sports", label: "All Sports", icon: Trophy },
  { href: "/leagues", label: "Leagues", icon: Trophy },
  { href: "/bookmakers", label: "Bookmakers", icon: Wallet },
  { href: "/become-tipster", label: "Become a Tipster", icon: UserPlus },
  { href: "/how-it-works", label: "How It Works", icon: BookOpen },
  { href: "/advertise", label: "Advertise", icon: Megaphone },
  { href: "/careers", label: "Careers", icon: Briefcase },
];

function MainLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { user, isAuthenticated, logout, isLoading } = useAuth()
  const { open: openAuthModal } = useAuthModal()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const { data: siteData } = useSiteSettings()
  const branding = {
    siteName: siteData?.siteName || "Betcheza",
    logoUrl: siteData?.logoUrl || "",
    logoDarkUrl: siteData?.logoDarkUrl || "",
  }

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href)

  return (
    <div className="min-h-screen bg-[#081a3d]">
      <div className="sticky top-0 z-40 w-full">
        <header className="w-full border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
            {/* Logo */}
            <Link href="/" className="flex shrink-0 items-center" aria-label={branding.siteName}>
              <img
                src={branding.logoUrl || '/betcheza-logo.png'}
                alt={branding.siteName}
                className="h-11 w-auto max-w-[170px] object-contain"
              />
            </Link>

            {/* Desktop navigation */}
            <nav className="ml-3 hidden items-center gap-0.5 lg:flex">
              {PRIMARY_NAV.map((item) => {
                const active = isActive(item.href)
                const count = item.badgeKey === 'today' ? 0 : 0
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] font-semibold transition-colors",
                      active
                        ? "bg-[#1d4ed8] text-white shadow-sm"
                        : "text-slate-700 hover:bg-slate-100 hover:text-[#1d4ed8]"
                    )}
                  >
                    {active && <item.icon className="h-4 w-4" />}
                    {item.label}
                    {count > 0 && (
                      <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-white/20 px-1 text-[10px] font-bold">
                        {count}
                      </span>
                    )}
                  </Link>
                )
              })}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-1 rounded-lg px-2.5 py-2 text-[13px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#1d4ed8]">
                    More
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  {MORE_NAV.map((item) => (
                    <DropdownMenuItem key={item.href} asChild>
                      <Link href={item.href} className="flex items-center gap-2">
                        <item.icon className="h-4 w-4 text-muted-foreground" />
                        <span className="flex-1">{item.label}</span>
                        {item.hot && (
                          <span className="rounded bg-orange-500 px-1 py-0.5 text-[9px] font-bold uppercase text-white">
                            HOT
                          </span>
                        )}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </nav>

            {/* Right side */}
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                aria-label="Search"
                onClick={() => setSearchOpen((v) => !v)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100"
              >
                <Search className="h-5 w-5" />
              </button>

              <div className="hidden text-slate-700 [&_button]:text-slate-700 [&_button:hover]:bg-slate-100 md:flex">
                <NotificationBell />
              </div>

              <div className="flex min-w-[5rem] items-center justify-end">
                {isLoading ? (
                  <div className="h-8 w-8 animate-pulse rounded-full bg-slate-200" />
                ) : isAuthenticated && user ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-9 gap-1.5 px-2 text-xs text-slate-800 hover:bg-slate-100 hover:text-slate-900">
                        <div className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-[#1d4ed8] text-[10px] font-semibold text-white">
                          {user.avatarUrl ? (
                            <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            user.displayName?.charAt(0).toUpperCase() || user.username?.charAt(0).toUpperCase() || 'U'
                          )}
                        </div>
                        <span className="hidden sm:inline">{user.displayName || user.username}</span>
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      <div className="p-2">
                        <p className="font-medium">{user.displayName || user.username}</p>
                        <p className="text-xs text-muted-foreground">@{user.username}</p>
                        {user.balance !== undefined && (
                          <p className="mt-1 font-mono text-sm text-success">
                            KES {user.balance?.toLocaleString() || '0'}
                          </p>
                        )}
                      </div>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild>
                        <Link href="/dashboard">
                          <User className="mr-2 h-4 w-4" />
                          Dashboard
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href="/dashboard/tips">My Tips</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href="/dashboard/wallet">Wallet</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href="/dashboard/referral">Refer &amp; Earn</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href="/dashboard/agent">Agent Dashboard</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href="/bookmarks">Bookmarks</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href="/settings">
                          <Settings className="mr-2 h-4 w-4" />
                          Settings
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {(['admin', 'super_admin', 'moderator', 'editor'] as string[]).includes(user.role) && (
                        <>
                          <DropdownMenuItem asChild>
                            <Link href="/admin" className="text-primary">
                              <Settings className="mr-2 h-4 w-4" />
                              Admin Panel
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                        </>
                      )}
                      <DropdownMenuItem onClick={logout} className="text-destructive">
                        <LogOut className="mr-2 h-4 w-4" />
                        Logout
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openAuthModal('login')}
                      className="h-9 rounded-lg border-[#1d4ed8] bg-white px-4 text-[13px] font-semibold text-[#1d4ed8] hover:bg-blue-50 hover:text-[#1d4ed8]"
                    >
                      Login
                    </Button>
                    <Button
                      size="sm"
                      className="hidden h-9 rounded-lg bg-[#1d4ed8] px-4 text-[13px] font-semibold text-white hover:bg-[#1e40af] sm:inline-flex"
                      onClick={() => openAuthModal('register')}
                    >
                      Register
                    </Button>
                  </div>
                )}
              </div>

              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 text-slate-700 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
                aria-label="Open menu"
                onClick={() => setMobileOpen(!mobileOpen)}
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </Button>
            </div>
          </div>

          {/* Search drawer */}
          {searchOpen && (
            <div className="border-t border-slate-200 bg-white px-4 py-2">
              <div className="mx-auto max-w-2xl">
                <HeaderSearch inline />
              </div>
            </div>
          )}

          {/* Mobile menu */}
          {mobileOpen && (
            <div className="max-h-[75vh] overflow-y-auto border-t border-slate-200 bg-white lg:hidden">
              <nav className="mx-auto grid max-w-7xl grid-cols-2 gap-1 p-3">
                {[...PRIMARY_NAV, ...MORE_NAV].map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium",
                      isActive(item.href)
                        ? "bg-[#1d4ed8] text-white"
                        : "text-slate-800 hover:bg-slate-100"
                    )}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                ))}
              </nav>
            </div>
          )}
        </header>
      </div>

      <main className="pb-20 md:pb-0">{children}</main>

      <div className="flex items-center justify-center gap-4 bg-[#081a3d] px-4 py-3 lg:hidden">
        <a
          href={WHATSAPP_GROUP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white"
        >
          <WhatsAppMarkIcon className="h-4 w-4" />
          Join WhatsApp
        </a>
        <NotificationBell />
      </div>

      <Footer />

      <BottomNav />
      <CookieBanner />
      <LiveScoreboardWidget />
      <WelcomeModal />
      <SocialOnboardingModal />
      <PushPromptBanner />
      <SupportChatWidget />
    </div>
  )
}

function MainLayoutWithCurrency({ children }: { children: React.ReactNode }) {
  return (
    <CurrencyProvider>
      <MainLayout>{children}</MainLayout>
    </CurrencyProvider>
  );
}

// Re-export as default so Next.js picks up the provider-wrapped version
export { MainLayoutWithCurrency as default };
