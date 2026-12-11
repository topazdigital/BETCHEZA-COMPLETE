/**
 * Jackpot settlement cron.
 *
 * Runs every 30 minutes. Fills finished scores on active jackpot games, then
 * settles a jackpot once every game has a confirmed final score. Sources:
 * the main match cache plus the free external result feeds.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAllMatches } from '@/lib/api/unified-sports-api';
import { fetchExternalFinishedMatches } from '@/lib/jackpot-results';
import { fillResolvedGameResults, settleFinishedJackpots } from '@/lib/jackpot-settle';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CRON_SECRET = process.env.CRON_SECRET || 'betcheza-cron-2024';

export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization');
  if (auth !== `Bearer ${CRON_SECRET}` && process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [cached, external] = await Promise.all([
      getAllMatches().catch(() => []),
      fetchExternalFinishedMatches(7).catch(() => []),
    ]);

    const seen = new Set<string>();
    const matches = [...cached, ...external].filter(m => {
      const key = `${m.homeTeam.name}|${m.awayTeam.name}|${String(m.kickoffTime).slice(0, 10)}`
        .toLowerCase().replace(/[^a-z0-9|]/g, '');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const filled = fillResolvedGameResults(matches);
    const { settled, waiting } = settleFinishedJackpots(matches);

    return NextResponse.json({
      success: true,
      matches: matches.length,
      externalMatches: external.length,
      filled,
      settled,
      waiting,
    });
  } catch (e) {
    console.error('[cron/jackpot-settle] error:', e);
    return NextResponse.json({ error: 'Settle failed', details: String(e) }, { status: 500 });
  }
}
