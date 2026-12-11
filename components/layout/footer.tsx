'use client';

import Link from 'next/link';
import { useSiteSettings } from '@/lib/hooks/use-site-settings';
import {
  Facebook,
  Twitter,
  Instagram,
  Youtube,
  Linkedin,
  Send,
  MessageCircle,
  Music2,
  Github,
  Twitch,
  ShieldCheck,
  Mail,
  ArrowUpRight,
  type LucideIcon,
} from 'lucide-react';

interface SocialLink {
  platform: string;
  url: string;
  handle?: string;
  enabled?: boolean;
}

const PLATFORM_META: Record<string, { label: string; icon: LucideIcon }> = {
  twitter: { label: 'Twitter / X', icon: Twitter },
  x: { label: 'X', icon: Twitter },
  facebook: { label: 'Facebook', icon: Facebook },
  instagram: { label: 'Instagram', icon: Instagram },
  youtube: { label: 'YouTube', icon: Youtube },
  tiktok: { label: 'TikTok', icon: Music2 },
  telegram: { label: 'Telegram', icon: Send },
  whatsapp: { label: 'WhatsApp', icon: MessageCircle },
  linkedin: { label: 'LinkedIn', icon: Linkedin },
  discord: { label: 'Discord', icon: MessageCircle },
  github: { label: 'GitHub', icon: Github },
  twitch: { label: 'Twitch', icon: Twitch },
};

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

function SocialIcons({ links }: { links: SocialLink[] }) {
  if (!links || links.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {links.map((link) => {
        const meta = PLATFORM_META[link.platform.toLowerCase()];
        const Icon = meta?.icon ?? MessageCircle;
        const label = meta?.label ?? link.platform;
        return (
          <a
            key={link.platform + link.url}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${label}${link.handle ? ` (${link.handle})` : ''}`}
            title={link.handle ? `${label} — ${link.handle}` : label}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-blue-100 transition-colors hover:border-amber-300 hover:bg-amber-400 hover:text-[#08183b]"
          >
            <Icon className="h-4 w-4" />
          </a>
        );
      })}
    </div>
  );
}

interface LinkGroup {
  title: string;
  links: Array<{ label: string; href: string }>;
}

const LINK_GROUPS: LinkGroup[] = [
  {
    title: 'Betting',
    links: [
      { label: "Today's Tips", href: '/tips' },
      { label: 'Matches', href: '/matches' },
      { label: 'Live Scores', href: '/live' },
      { label: 'Results', href: '/results' },
      { label: 'Jackpots', href: '/jackpots' },
      { label: 'Betting Markets', href: '/specials' },
      { label: 'All Sports', href: '/sports' },
      { label: 'Bookmakers', href: '/bookmakers' },
    ],
  },
  {
    title: 'Community',
    links: [
      { label: 'Tipsters', href: '/tipsters' },
      { label: 'Leaderboard', href: '/leaderboard' },
      { label: 'Competitions', href: '/competitions' },
      { label: 'Community Feed', href: '/feed' },
      { label: 'Challenges', href: '/challenges' },
      { label: 'Become a Tipster', href: '/become-tipster' },
      { label: 'Betting Academy', href: '/betting-academy' },
      { label: 'AI Predictor', href: '/predictor' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About Us', href: '/about' },
      { label: 'How It Works', href: '/how-it-works' },
      { label: 'Sports News', href: '/news' },
      { label: 'Careers', href: '/careers' },
      { label: 'Advertise with Us', href: '/advertise' },
      { label: 'Partner With Us', href: '/partner' },
      { label: 'Contact Us', href: '/contact' },
    ],
  },
  {
    title: 'Support',
    links: [
      { label: 'Help Center', href: '/help' },
      { label: 'FAQ', href: '/faq' },
      { label: 'Responsible Gambling', href: '/responsible-gambling' },
      { label: 'Terms of Service', href: '/terms' },
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Cookie Policy', href: '/cookies' },
    ],
  },
];

export function Footer() {
  const { data } = useSiteSettings();
  const siteName = data?.siteName || 'Betcheza';
  const description =
    data?.siteDescription ||
    'Expert betting tips, live scores and AI analysis for Kenyan sports fans. Research smarter, bet responsibly, win more.';
  const socialLinks = (data?.socialLinks ?? []).filter(
    (l) => l.enabled !== false && l.url,
  );
  const footerLogoSrc = data?.footerLogoUrl || data?.logoUrl || '/betcheza-logo.png';
  const year = new Date().getFullYear();

  return (
    <footer className="relative overflow-hidden bg-[#071733] text-blue-100">
      {/* Decorative top glow + hairline */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-40 h-80 w-80 rounded-full bg-blue-500/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 top-10 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />

      {/* pb-20 keeps the last links clear of the fixed mobile bottom nav */}
      <div className="relative mx-auto max-w-7xl px-4 pb-28 pt-10 sm:px-6 md:pb-8 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Brand */}
          <div className="lg:col-span-4">
            <Link href="/" className="inline-flex items-center gap-2.5" aria-label={siteName}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={footerLogoSrc}
                alt=""
                width={44}
                height={44}
                loading="lazy"
                decoding="async"
                className="h-11 w-11 rounded-xl bg-white/5 object-contain p-0.5 ring-1 ring-white/10"
              />
              <span className="text-xl font-black tracking-tight text-white">
                <span className="text-amber-400">{siteName.charAt(0)}</span>
                {siteName.slice(1)}
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-[13px] leading-relaxed text-blue-200/80">
              {description}
            </p>

            <div className="mt-5 inline-flex items-center gap-2 rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-[11px] font-semibold text-emerald-200">
              <ShieldCheck className="h-4 w-4" />
              <span>18+ only. Bet responsibly.</span>
            </div>

            {socialLinks.length > 0 && (
              <div className="mt-5">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-blue-200/60">
                  Follow us
                </p>
                <SocialIcons links={socialLinks} />
              </div>
            )}
          </div>

          {/* Link columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8">
            {LINK_GROUPS.map((group) => (
              <nav key={group.title} aria-label={group.title} className="min-w-0">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-white">
                  {group.title}
                </h3>
                <ul className="mt-2.5 space-y-1.5">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="group inline-flex items-center gap-1 text-[12.5px] text-blue-200/75 transition-colors hover:text-amber-300 sm:text-[13px]"
                      >
                        {link.label}
                        <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        {/* Contact strip */}
        <div className="mt-10 flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] text-blue-200/80">
            Questions, feedback or partnership ideas? We reply fast.
          </p>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 text-[12px] font-semibold text-amber-300 hover:text-amber-200"
          >
            <Mail className="h-4 w-4" />
            Contact the team
          </Link>
        </div>

        {/* Bottom bar */}
        <div className="mt-6 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-5 text-center sm:flex-row sm:text-left">
          <p className="text-[11px] text-blue-200/60">
            &copy; {year} {siteName}. All rights reserved.
          </p>
          <p className="max-w-xl text-[11px] leading-relaxed text-blue-200/60">
            Gambling can be addictive. Play with money you can afford to lose.
            Support: BeGambleAware.org | gamblingtherapy.org
          </p>
        </div>
      </div>
    </footer>
  );
}
