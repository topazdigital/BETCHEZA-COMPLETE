import { NextRequest, NextResponse } from 'next/server';
import { seedFakeChallengesFromMatches } from '@/lib/challenges-store';
import { upcomingMatchSnapshots, toMatchSnapshot } from '@/lib/match-snapshots';
import { getAllMatches } from '@/lib/api/unified-sports-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CRON_SECRET = process.env.CRON_SECRET || 'betcheza-cron-2024';

/**
 * Keep bot challenges on the board. Bots open a challenge on a real fixture
 * and accept it right away, so the page shows live duels before real users
 * join. Stops adding once enough bot challenges are open.
 */
export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization');
  const secret = req.nextUrl.searchParams.get('secret');
  if (auth !== `Bearer ${CRON_SECRET}` && secret !== CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    let snapshots = await upcomingMatchSnapshots(10);
    if (snapshots.length < 5) {
      // Fallback: take any scheduled fixture we have, soonest first.
      const all = await getAllMatches();
      const now = Date.now();
      snapshots = all
        .filter(m => m.status === 'scheduled' && m.kickoffTime)
        .filter(m => new Date(m.kickoffTime).getTime() > now - 15 * 60_000)
        .sort((a, b) => new Date(a.kickoffTime).getTime() - new Date(b.kickoffTime).getTime())
        .slice(0, 10)
        .map(toMatchSnapshot);
    }

    const seeded = await seedFakeChallengesFromMatches(snapshots);
    return NextResponse.json({ ok: true, fixtures: snapshots.length, seeded });
  } catch (e) {
    console.error('[challenge-seed]', e);
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
