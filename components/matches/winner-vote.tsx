"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { Trophy, Users, CheckCircle2 } from "lucide-react";
import { TeamLogo } from "@/components/ui/team-logo";
import { cn } from "@/lib/utils";

type Pick = "home" | "draw" | "away";

interface Totals {
  home: number;
  draw: number;
  away: number;
  total: number;
}

interface VoteResponse {
  matchId: string;
  totals: Totals;
  myVote: Pick | null;
}

interface WinnerVoteProps {
  matchId: string;
  homeName: string;
  awayName: string;
  homeLogo?: string;
  awayLogo?: string;
  /** Hide the draw option for sports where ties don't apply (e.g. basketball, tennis). */
  allowDraw?: boolean;
  /**
   * Status of the match — when it's anything other than `scheduled` we lock
   * the poll and show the final crowd sentiment without accepting new votes.
   */
  matchStatus?: string;
  /** Kickoff time; if it's already in the past we also lock the poll. */
  kickoffTime?: string | Date;
}

const fetcher = (url: string) => fetch(url, { credentials: "include" }).then((r) => r.json());

function pct(value: number, total: number): number {
  if (!total) return 0;
  return Math.round((value / total) * 100);
}

export function WinnerVote({
  matchId,
  homeName,
  awayName,
  homeLogo,
  awayLogo,
  allowDraw = true,
  matchStatus,
  kickoffTime,
}: WinnerVoteProps) {
  // Lock voting once the match has kicked off. We mirror the same rule the
  // server uses (status check + kickoff timestamp) so users get instant UI
  // feedback instead of waiting for a 409 round-trip.
  const lockedStatuses = new Set(['live', 'halftime', 'extra_time', 'penalties', 'finished']);
  const kickoffMs = kickoffTime
    ? (kickoffTime instanceof Date ? kickoffTime.getTime() : new Date(kickoffTime).getTime())
    : NaN;
  const locked = (matchStatus ? lockedStatuses.has(matchStatus) : false)
    || (Number.isFinite(kickoffMs) && kickoffMs <= Date.now());
  const url = `/api/matches/${encodeURIComponent(matchId)}/vote`;
  const { data, mutate, isLoading } = useSWR<VoteResponse>(url, fetcher, {
    revalidateOnFocus: false,
  });
  const [submitting, setSubmitting] = useState<Pick | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  // Local optimistic copy so the bars react immediately on click.
  const [optimistic, setOptimistic] = useState<VoteResponse | null>(null);
  useEffect(() => {
    if (data) setOptimistic(null);
  }, [data]);

  const view = optimistic ?? data;
  const totals = view?.totals ?? { home: 0, draw: 0, away: 0, total: 0 };
  const myVote = view?.myVote ?? null;
  const hasVoted = !!myVote;

  const homePct = pct(totals.home, totals.total);
  const drawPct = pct(totals.draw, totals.total);
  const awayPct = pct(totals.away, totals.total);

  async function cast(pick: Pick) {
    if (hasVoted || submitting || locked) return;
    setSubmitting(pick);
    // Optimistic update
    const next: VoteResponse = {
      matchId,
      totals: {
        ...totals,
        [pick]: totals[pick] + 1,
        total: totals.total + 1,
      },
      myVote: pick,
    };
    setOptimistic(next);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ pick }),
      });
      const json = (await res.json()) as VoteResponse & { ok?: boolean; reason?: string };
      if (!res.ok && json.reason === "already_voted") {
        setFlash("You've already voted on this match.");
      } else if (!res.ok && json.reason === "voting_closed") {
        setFlash("Voting has closed — the match has already kicked off.");
      }
      // Replace optimistic with server truth.
      await mutate(json, { revalidate: false });
      setOptimistic(null);
    } catch {
      setFlash("Couldn't record your vote. Please try again.");
      setOptimistic(null);
      await mutate();
    } finally {
      setSubmitting(null);
      if (flash) setTimeout(() => setFlash(null), 2500);
    }
  }

  const buttons: Array<{ pick: Pick; label: string; logo?: string; pctVal: number; count: number }> = [
    { pick: "home", label: homeName, logo: homeLogo, pctVal: homePct, count: totals.home },
    ...(allowDraw
      ? [{ pick: "draw" as const, label: "Draw", logo: undefined, pctVal: drawPct, count: totals.draw }]
      : []),
    { pick: "away", label: awayName, logo: awayLogo, pctVal: awayPct, count: totals.away },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-[#c7d9f8] bg-white shadow-sm">
      {/* Navy header — same band as the other match-page cards */}
      <div className="flex items-center justify-between gap-2 bg-[linear-gradient(100deg,#0b2450_0%,#123a86_100%)] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/15">
            <Trophy className="h-3.5 w-3.5 text-amber-300" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-extrabold uppercase tracking-wide text-white">
              Who will win?
            </p>
            <p className="text-[9.5px] font-semibold text-blue-200">Crowd poll</p>
          </div>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white">
          <Users className="h-3 w-3" />
          {totals.total.toLocaleString()} {totals.total === 1 ? "vote" : "votes"}
        </span>
      </div>

      <div className="p-2.5">
        <div className={cn("grid gap-2", allowDraw ? "grid-cols-3" : "grid-cols-2")}>
          {buttons.map(({ pick, label, logo, pctVal, count }) => {
            const isMine = myVote === pick;
            const disabled = hasVoted || submitting !== null || locked;
            const revealResults = hasVoted || locked;
            return (
              <button
                key={pick}
                type="button"
                onClick={() => cast(pick)}
                disabled={disabled}
                title={count > 0 ? `${count} ${count === 1 ? "vote" : "votes"}` : undefined}
                className={cn(
                  "group relative overflow-hidden rounded-lg border bg-[#f6f9ff] px-1.5 pb-2.5 pt-2 text-center transition-all",
                  isMine
                    ? "border-[#1d4ed8] bg-white ring-2 ring-[#1d4ed8]/20"
                    : "border-slate-200",
                  !disabled && !isMine && "hover:-translate-y-0.5 hover:border-[#1d4ed8]/50 hover:bg-white hover:shadow-sm motion-reduce:transform-none",
                  disabled && !isMine && "opacity-80",
                )}
              >
                <span className="flex flex-col items-center gap-1">
                  {pick === "draw" ? (
                    <span
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-full border-2 text-[13px] font-black",
                        isMine
                          ? "border-[#1d4ed8] bg-[#1d4ed8] text-white"
                          : "border-slate-200 bg-white text-slate-500 group-hover:border-[#1d4ed8]/60 group-hover:text-[#1d4ed8]",
                      )}
                    >
                      X
                    </span>
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center">
                      <TeamLogo teamName={label} logoUrl={logo} size="sm" />
                    </span>
                  )}
                  <span className="w-full truncate text-[10.5px] font-bold leading-tight text-[#0b1e46]">
                    {label}
                  </span>
                  {revealResults ? (
                    <span className="flex items-center gap-1 text-[15px] font-black leading-none tabular-nums text-[#1d4ed8]">
                      {pctVal}%
                      {isMine && <CheckCircle2 className="h-3 w-3" />}
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#eaf1fe] px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-[#1d4ed8]">
                      Vote
                    </span>
                  )}
                </span>
                {revealResults && (
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-x-0 bottom-0 h-1",
                      isMine ? "bg-[#1d4ed8]" : "bg-[#c7d9f8]",
                    )}
                    style={{ width: `${pctVal}%` }}
                  />
                )}
              </button>
            );
          })}
        </div>

        <p className="mt-2 flex items-center gap-1 text-[10.5px] font-medium text-slate-500">
          {isLoading
            ? "Loading votes…"
            : locked
              ? "Voting closed — match started."
              : hasVoted
                ? "Thanks! Results update live."
                : "One vote per device · no login needed."}
        </p>
        {flash && (
          <p className="mt-1 text-[10.5px] font-semibold text-amber-600">{flash}</p>
        )}
      </div>
    </div>
  );
}
