import { NextRequest, NextResponse } from 'next/server';
import { getJackpotById } from '@/lib/jackpot-store';
import { predictJackpotRecord, predictMissingJackpots, lastAIError } from '@/lib/jackpot-predict';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { jackpotId } = body;

    if (!jackpotId) {
      return NextResponse.json({ error: 'jackpotId required' }, { status: 400 });
    }

    const jackpot = getJackpotById(jackpotId);
    if (!jackpot) {
      return NextResponse.json({ error: 'Jackpot not found' }, { status: 404 });
    }

    const updated = await predictJackpotRecord(jackpot);
    return NextResponse.json({ success: true, jackpot: updated, aiError: lastAIError() });
  } catch (e) {
    console.error('[jackpot predict] error:', e);
    return NextResponse.json({ error: 'Prediction failed' }, { status: 500 });
  }
}

// GET: predict all active jackpots that have no picks yet
export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET || 'betcheza-cron';
    if (authHeader !== `Bearer ${cronSecret}` && process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { predicted, total } = await predictMissingJackpots();
    return NextResponse.json({ success: true, predicted, total });
  } catch (e) {
    console.error('[jackpot predict/GET] error:', e);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
