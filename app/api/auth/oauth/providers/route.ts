import { NextResponse } from 'next/server';
import { getOAuthConfig, type OAuthProvider } from '@/lib/oauth-config-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Providers that the sign-in screen can actually run.
 * A provider must be switched on AND have every value it needs, otherwise
 * the button is hidden. This keeps the buttons honest: no dead buttons that
 * lead to a "_not_configured" error.
 */
const SUPPORTED: OAuthProvider[] = ['google', 'facebook', 'apple', 'github'];

function isReady(provider: OAuthProvider, cfg: Awaited<ReturnType<typeof getOAuthConfig>>): boolean {
  const c = cfg[provider];
  if (!c?.enabled || !c.clientId?.trim() || !c.clientSecret?.trim()) return false;

  // Apple also needs the JWT signing values, or the flow fails at Apple.
  if (provider === 'apple') {
    const e = c.extra || {};
    if (!e.teamId?.trim() || !e.keyId?.trim() || !e.privateKey?.trim()) return false;
  }
  return true;
}

export async function GET() {
  try {
    const cfg = await getOAuthConfig();
    const providers = SUPPORTED.filter((p) => isReady(p, cfg));
    return NextResponse.json(
      { providers },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json({ providers: [] }, { status: 200 });
  }
}
