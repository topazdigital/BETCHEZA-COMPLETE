'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  ShieldCheck,
  Ticket,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

const DISMISSAL_KEY = 'betcheza-strategy-promo-dismissed-until';
const SESSION_KEY = 'betcheza-strategy-promo-shown';
const DISMISSAL_DAYS = 7;
const POPUP_DELAY_MS = 8_000;
const WEEKLY_TARGET_PAYOUTS = 165_000;

const planDays = [
  { day: '01', label: 'Join and get day 1' },
  { day: '02', label: 'Get the next pick' },
  { day: '03', label: 'Check the result' },
  { day: '04–07', label: 'Repeat for 7 days' },
];

function hasActiveDismissal() {
  try {
    const dismissedUntil = Number(window.localStorage.getItem(DISMISSAL_KEY));
    return Number.isFinite(dismissedUntil) && dismissedUntil > Date.now();
  } catch {
    return false;
  }
}

function wasShownThisSession() {
  try {
    return window.sessionStorage.getItem(SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

function markShownThisSession() {
  try {
    window.sessionStorage.setItem(SESSION_KEY, 'true');
  } catch {
    // The in-memory state still prevents another opening on this page.
  }
}

function saveDismissal() {
  try {
    const expiresAt = Date.now() + DISMISSAL_DAYS * 24 * 60 * 60 * 1000;
    window.localStorage.setItem(DISMISSAL_KEY, String(expiresAt));
  } catch {
    // Dismissal remains effective for this visit if storage is unavailable.
  }
}

function StrategyPlanVisual() {
  return (
    <div
      role="group"
      aria-label="A seven-day plan, beginning today"
      className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#10283a] p-4 text-white sm:p-5"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-14 -top-20 h-56 w-56 rounded-full border border-[#c7ef67]/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 -top-12 h-40 w-40 rounded-full border border-[#c7ef67]/10"
      />
      <div className="relative">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#c7ef67]">
              How the week works
            </p>
            <p className="mt-1 text-sm font-semibold text-white/90">
              One pick each day. Seven days.
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#c7ef67]/20 bg-[#c7ef67]/10 text-[#c7ef67]">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>

        <div className="space-y-2">
          {planDays.map((item, index) => (
            <div
              key={item.day}
              className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.045] px-3 py-2.5"
            >
              <span
                className={`flex h-7 min-w-7 items-center justify-center rounded-lg px-1 text-[10px] font-bold tabular-nums ${
                  index === 0
                    ? 'bg-[#c7ef67] text-[#10283a]'
                    : 'bg-white/10 text-white/65'
                }`}
              >
                {index === 0 ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : item.day}
              </span>
              <span className={`text-xs ${index === 0 ? 'font-semibold text-white' : 'text-white/65'}`}>
                {item.label}
              </span>
              {index === 0 && (
                <span className="ml-auto text-[9px] font-semibold uppercase tracking-[0.14em] text-[#c7ef67]">
                  Today
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-white/60">
          <Clock3 className="h-3.5 w-3.5 text-[#c7ef67]" aria-hidden="true" />
          The plan starts when you subscribe
        </div>
      </div>
    </div>
  );
}

export function StrategyPromo() {
  const pathname = usePathname();
  const [popupOpen, setPopupOpen] = useState(false);

  useEffect(() => {
    if (pathname !== '/' || hasActiveDismissal() || wasShownThisSession()) return;

    const timer = window.setTimeout(() => {
      if (hasActiveDismissal() || wasShownThisSession()) return;
      markShownThisSession();
      setPopupOpen(true);
    }, POPUP_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [pathname]);

  function dismissPopup() {
    saveDismissal();
    setPopupOpen(false);
  }

  return (
    <>
      <section
        data-testid="strategy-home-promo"
        aria-labelledby="strategy-promo-title"
        className="relative isolate my-5 overflow-hidden rounded-[1.4rem] bg-[#10283a] text-white shadow-[0_18px_55px_-30px_rgba(16,40,58,0.65)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-[48%] bg-[radial-gradient(ellipse_at_75%_50%,rgba(199,239,103,0.12),transparent_60%)] sm:block"
        />
        <div className="relative grid gap-4 p-4 sm:gap-5 sm:p-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-8 lg:p-7">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#c7ef67]/25 bg-[#c7ef67]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#d7f69a]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#c7ef67]" aria-hidden="true" />
              The Betcheza weekly plan
            </div>
            <h2
              id="strategy-promo-title"
              className="max-w-xl text-balance text-[1.7rem] font-black leading-[1.08] tracking-[-0.045em] sm:text-3xl lg:text-[2.65rem]"
            >
              One football pick a day.
               <span className="text-[#93c5fd]"> For seven days.</span>
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/70 sm:text-[15px]">
              Join the weekly plan and we send you one pick each day, with a short reason for it. Day 1 starts the moment you join.
            </p>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/strategy"
                data-testid="strategy-home-cta"
                className="group inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#2563eb] px-5 py-3 text-sm font-bold text-white transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-[#1d4ed8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60a5fa] motion-reduce:transform-none motion-reduce:transition-none"
              >
                See this week&apos;s picks
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
              </Link>
              <div className="text-xs text-white/65">
                <p>
                  <span className="font-semibold text-white">KES {WEEKLY_TARGET_PAYOUTS.toLocaleString()}</span>
                  {' '}in target payouts across the 7 days
                </p>
                <p className="mt-1 text-[10px] text-white/55">
                  You see the record and the price before you pay.
                </p>
              </div>
            </div>
            <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-white/50">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c7ef67]/80" aria-hidden="true" />
              Picks are for information, not a promise of returns. Bet responsibly and only what you can afford to lose.
            </p>
          </div>

          <div className="lg:pl-2">
             <StrategyPlanVisual />
          </div>
        </div>
      </section>

      <Dialog
        open={popupOpen}
        onOpenChange={(open) => {
          if (!open && popupOpen) dismissPopup();
          else setPopupOpen(open);
        }}
      >
        <DialogContent
          data-testid="strategy-promo-popup"
          showCloseButton={false}
          className="flex max-h-[min(92dvh,780px)] w-[calc(100%-1rem)] max-w-[min(31rem,calc(100%-1rem))] flex-col overflow-hidden rounded-[1.5rem] border border-[#23425a] bg-[#081826] p-0 text-white shadow-[0_30px_90px_-24px_rgba(2,10,18,0.9)] duration-200 motion-reduce:animate-none motion-reduce:transition-none sm:w-[calc(100%-2rem)]"
        >
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[inherit]">
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[#c7ef67]/20 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-20 h-56 w-56 rounded-full bg-[#2563eb]/25 blur-3xl" />

            <div className="relative min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="mb-3 flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#c7ef67]/25 bg-[#c7ef67]/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.2em] text-[#d7f69a]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#c7ef67]" aria-hidden="true" />
                  Betcheza weekly plan
                </span>
                <button
                  type="button"
                  data-testid="strategy-promo-dismiss"
                  onClick={dismissPopup}
                  aria-label="Close strategy promotion"
                  className="-mr-1 -mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c7ef67] motion-reduce:transition-none"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <DialogTitle className="text-balance text-[1.65rem] font-black leading-[1.05] tracking-[-0.04em] text-white sm:text-[2rem]">
                One pick a day.
                <span className="block text-[#c7ef67]">Seven days. One clear plan.</span>
              </DialogTitle>
              <DialogDescription className="mt-2 text-[12.5px] leading-relaxed text-white/65">
                Each day we send one football pick with a short reason. Day 1 starts when you join. You see the record and the price before you pay.
              </DialogDescription>

              {/* A ticket stub makes the offer feel concrete and easy to scan. */}
              <div className="relative mt-4 overflow-hidden rounded-2xl border border-[#c7ef67]/25 bg-[linear-gradient(140deg,#123349_0%,#0a1d2b_70%)] p-4">
                <div aria-hidden="true" className="absolute -left-2.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-[#081826]" />
                <div aria-hidden="true" className="absolute -right-2.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-[#081826]" />

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[#c7ef67]">
                      7-day target payout
                    </p>
                    <p className="mt-1 text-[1.9rem] font-black leading-none tracking-[-0.04em] text-white">
                      KES {WEEKLY_TARGET_PAYOUTS.toLocaleString()}
                    </p>
                    <p className="mt-1.5 text-[10px] text-white/45">
                      Only if every daily target hits. Not a promise.
                    </p>
                  </div>
                  <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[#c7ef67] text-[#0b1b2b] shadow-[0_10px_30px_-12px_rgba(199,239,103,0.8)]">
                    <span className="text-lg font-black leading-none">7</span>
                    <span className="text-[8px] font-bold uppercase tracking-[0.14em]">days</span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-1 border-t border-dashed border-white/15 pt-3">
                  {['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7'].map((day, index) => (
                    <span
                      key={day}
                      className={`flex h-6 flex-1 items-center justify-center rounded-md text-[9px] font-bold ${
                        index === 0
                          ? 'bg-[#c7ef67] text-[#0b1b2b]'
                          : 'bg-white/[0.07] text-white/45'
                      }`}
                    >
                      {index === 0 ? <Check className="h-3 w-3" aria-hidden="true" /> : index + 1}
                    </span>
                  ))}
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-[10px] text-white/50">
                  <Clock3 className="h-3 w-3 text-[#c7ef67]" aria-hidden="true" />
                  Day 1 is the day you subscribe
                </p>
              </div>

              <ul className="mt-3.5 space-y-2">
                {[
                  { icon: Ticket, title: 'Join the plan', text: 'One payment for the week. You see the price first.' },
                  { icon: CalendarDays, title: 'Get one pick a day', text: 'A football pick with a short reason, every day.' },
                  { icon: Check, title: 'Check the result', text: 'Every pick is recorded, so the record stays honest.' },
                ].map((step, index) => {
                  const Icon = step.icon;
                  return (
                    <li
                      key={step.title}
                      className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] p-2.5"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#c7ef67]/15 text-[11px] font-black text-[#c7ef67]">
                        {index + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[12px] font-bold text-white">{step.title}</span>
                        <span className="block text-[11px] leading-snug text-white/55">{step.text}</span>
                      </span>
                      <Icon className="ml-auto h-4 w-4 shrink-0 text-white/25" aria-hidden="true" />
                    </li>
                  );
                })}
              </ul>

              <p className="mt-3 flex items-start gap-2 text-[10px] leading-relaxed text-white/40">
                <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-[#c7ef67]/70" aria-hidden="true" />
                Betting involves risk. Picks can lose. Bet responsibly, and never wager money you cannot afford to lose.
              </p>
            </div>

            {/* The action never scrolls away on a short phone screen. */}
            <div className="shrink-0 border-t border-white/10 bg-[#081826] px-4 py-3 sm:px-6">
              <Link
                href="/strategy"
                data-testid="strategy-popup-cta"
                className="group inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#c7ef67] px-4 py-3 text-sm font-black text-[#081826] transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-[#d7f69a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c7ef67] motion-reduce:transform-none motion-reduce:transition-none"
              >
                See this week&apos;s picks
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
              </Link>
              <p className="mt-1.5 text-center text-[10px] text-white/40">
                No payment yet · You see the plan first
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
