/**
 * Jackpot sync cron.
 *
 * Pulls the live jackpot cards, keeps the stored record for the current round,
 * replaces it when a new round is published, and predicts every new card.
 * All source handling lives in lib/jackpot-pull.ts.
 */

import { NextRequest, NextResponse } from 'next/server';
import { syncJackpots } from '@/lib/jackpot-sync';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CRON_SECRET = process.env.CRON_SECRET || 'betcheza-cron-2024';

export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization');
  if (auth !== `Bearer ${CRON_SECRET}` && process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await syncJackpots();
    return NextResponse.json({ success: true, ...result });
  } catch (e) {
    console.error('[cron/jackpot-sync] error:', e);
    return NextResponse.json({ error: 'Sync failed', details: String(e) }, { status: 500 });
  }
}
