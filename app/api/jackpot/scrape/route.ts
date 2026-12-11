/**
 * Jackpot scrape endpoint — the admin "Refresh" button.
 * Uses the same pull + predict pipeline as the hourly cron.
 */

import { NextRequest, NextResponse } from 'next/server';
import { syncJackpots } from '@/lib/jackpot-sync';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET || 'betcheza-cron';
    if (authHeader !== `Bearer ${cronSecret}` && process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const result = await syncJackpots();
    return NextResponse.json({ success: true, ...result });
  } catch (e) {
    console.error('[jackpot scrape] error:', e);
    return NextResponse.json({ error: 'Scrape failed', details: String(e) }, { status: 500 });
  }
}
