'use client';

import { useState } from 'react';
import type { JackpotGame } from '@/lib/jackpot-types';
import { PICK_STYLE } from './jackpot-theme';

export function PickChip({ pick }: { pick?: string }) {
  if (!pick) return <span className="text-[10px] text-[#7f95bd]">—</span>;
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded border px-1 text-[10px] font-bold ${
        PICK_STYLE[pick] || 'bg-white/10 text-white border-white/20'
      }`}
    >
      {pick}
    </span>
  );
}

export function ConfidenceBar({ value }: { value: number }) {
  const pct = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div className="flex items-center gap-1.5">
      <div className="jp-bar hidden w-20 sm:block">
        <i style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[10px] font-bold tabular-nums text-white">{pct}%</span>
    </div>
  );
}

/** Compact match table: #, match, competition, pick, confidence, analysis, status. */
export function JackpotGamesTable({ games, initialRows = 5 }: { games: JackpotGame[]; initialRows?: number }) {
  const [showAll, setShowAll] = useState(false);

  if (!games.length) {
    return <p className="px-3 py-6 text-center text-xs text-[#93a7ca]">Fixture list not published yet. Check back soon.</p>;
  }

  const rows = showAll ? games : games.slice(0, initialRows);

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="jp-table min-w-[340px] sm:min-w-0">
          <thead>
            <tr>
              <th className="w-6">#</th>
              <th>Match</th>
              <th className="hidden sm:table-cell">Competition</th>
              <th className="text-center">1 / X / 2</th>
              <th>
                <span className="sm:hidden">Conf.</span>
                <span className="hidden sm:inline">AI Confidence</span>
              </th>
              <th className="hidden md:table-cell">Analysis</th>
              <th className="text-center">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((g, i) => {
              const pick = g.aiPrediction || g.prediction;
              const conf = g.aiConfidence ?? 0;
              return (
                <tr key={g.id || i}>
                  <td className="tabular-nums text-[#7f95bd]">{i + 1}</td>
                  <td className="max-w-[190px]">
                    <span className="font-semibold text-white">{g.home}</span>
                    <span className="text-[#7f95bd]"> vs </span>
                    <span className="font-semibold text-white">{g.away}</span>
                  </td>
                  <td className="hidden sm:table-cell text-[#a9bce0]">{g.league || 'Football'}</td>
                  <td className="text-center">
                    <PickChip pick={pick} />
                  </td>
                  <td>
                    <ConfidenceBar value={conf} />
                  </td>
                  <td className="hidden md:table-cell max-w-[200px] truncate text-[#93a7ca]">{g.aiReasoning || '—'}</td>
                  <td className="text-center">
                    {conf >= 80 ? (
                      <span className="whitespace-nowrap rounded bg-[#ffc21e]/15 px-1.5 py-0.5 text-[9px] font-bold jp-gold">★ Banker</span>
                    ) : (
                      <span className="whitespace-nowrap rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">✓ Pick</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {games.length > initialRows && (
        <button
          onClick={() => setShowAll((v) => !v)}
          className="mt-2 w-full rounded-lg border border-white/10 py-1.5 text-[11px] font-bold text-[#cfe0ff] transition-colors hover:bg-white/5"
        >
          {showAll ? '↑ Show fewer matches' : `↓ Show all ${games.length} matches`}
        </button>
      )}
    </div>
  );
}
