import { NextRequest, NextResponse } from 'next/server';
import { seedAutoCompetitions } from '@/lib/competition-auto';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CRON_SECRET = process.env.CRON_SECRET || 'betcheza-cron-2024';

/** Create the daily, weekly, monthly and league-gameweek competitions. */
export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization');
  const secret = req.nextUrl.searchParams.get('secret');
  if (auth !== `Bearer ${CRON_SECRET}` && secret !== CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await seedAutoCompetitions();
    return NextResponse.json({ ok: !result.error, ...result });
  } catch (e) {
    console.error('[competition-seed]', e);
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
