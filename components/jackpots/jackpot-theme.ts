// Shared dark navy / gold theme for every jackpot page.
// The CSS is scoped to `#jp` so it never leaks into the rest of the site.

export const JP_CSS = `
#jp{background:radial-gradient(1200px 500px at 50% -10%, #12305f 0%, #071633 45%, #050f24 100%);color:#eaf0ff;border-radius:16px;padding:8px 0 14px;}
#jp .jp-card{background:linear-gradient(180deg,#0c1f44 0%,#091731 100%);border:1px solid rgba(255,255,255,.09);border-radius:12px;box-shadow:0 8px 20px rgba(0,0,0,.22);}
#jp .jp-tile{background:linear-gradient(180deg,#0f2757 0%,#0a1a3c 100%);border:1px solid rgba(255,194,30,.38);border-radius:12px;box-shadow:0 8px 20px rgba(0,0,0,.25);}
#jp .jp-tile.on{border-color:#ffc21e;box-shadow:0 0 0 1px #ffc21e,0 10px 24px rgba(255,178,0,.18);}
#jp .jp-title{font-size:13px;font-weight:800;color:#eaf0ff;display:flex;align-items:center;gap:6px;letter-spacing:.01em;}
#jp .jp-sub{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#a9bce0;}
#jp .jp-gold{color:#ffc21e;}
#jp .jp-chip{font-size:10px;font-weight:700;color:#cfe0ff;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);border-radius:999px;padding:3px 9px;}
#jp .jp-btn-gold{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:linear-gradient(180deg,#ffd451 0%,#ffb100 100%);color:#0b1730;font-weight:800;border-radius:9px;box-shadow:0 6px 16px rgba(255,178,0,.25);transition:transform .15s ease,filter .15s ease;}
#jp .jp-btn-gold:hover{filter:brightness(1.05);transform:translateY(-1px);}
#jp .jp-btn-ghost{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#eaf0ff;font-weight:700;border-radius:9px;}
#jp .jp-btn-ghost:hover{background:rgba(255,255,255,.1);}
#jp .jp-hero{position:relative;overflow:hidden;border-radius:16px;border:1px solid rgba(255,255,255,.08);}
#jp .jp-hero-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;}
#jp .jp-hero-shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(4,15,36,.95) 0%,rgba(4,15,36,.72) 50%,rgba(4,15,36,.22) 100%);}
#jp .jp-tab{display:inline-flex;align-items:center;gap:5px;border-radius:8px;padding:6px 11px;font-size:11px;font-weight:700;color:#b8c8e8;border:1px solid transparent;white-space:nowrap;transition:background .15s,color .15s;}
#jp .jp-tab:hover{background:rgba(255,255,255,.06);color:#fff;}
#jp .jp-tab.on{background:linear-gradient(90deg,#1656e0 0%,#2f7bff 100%);color:#fff;box-shadow:0 6px 16px rgba(30,90,220,.35);}
#jp .jp-bar{height:6px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden;}
#jp .jp-bar>i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#22c55e,#4ade80);}
#jp .jp-table{width:100%;border-collapse:collapse;}
#jp .jp-table th{font-size:9px;text-transform:uppercase;letter-spacing:.06em;color:#7f95bd;font-weight:700;text-align:left;padding:6px;border-bottom:1px solid rgba(255,255,255,.1);white-space:nowrap;}
#jp .jp-table td{padding:7px 6px;border-bottom:1px solid rgba(255,255,255,.06);font-size:11px;color:#dbe7ff;vertical-align:middle;}
#jp .jp-table tr:last-child td{border-bottom:0;}
#jp .jp-table tbody tr:hover{background:rgba(255,255,255,.03);}
#jp .bg-card,#jp .bg-card\\/80{background-color:#0c1e42!important;}
#jp .bg-muted,#jp .bg-muted\\/80,#jp .bg-muted\\/60,#jp .bg-muted\\/50,#jp .bg-muted\\/40,#jp .bg-muted\\/20{background-color:rgba(255,255,255,.06)!important;}
#jp .text-foreground{color:#eaf0ff!important;}
#jp .text-muted-foreground{color:#93a7ca!important;}
#jp .border-border,#jp .border-border\\/40,#jp .border-border\\/50,#jp .border-border\\/60{border-color:rgba(255,255,255,.10)!important;}
#jp .border-dashed{border-color:rgba(255,255,255,.2)!important;}
@media(min-width:640px){#jp{padding:12px 0 20px;}}
`;

/** "KES 17,000,000" / "17000000" -> 17000000 */
export function parseAmount(value: string | number | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const n = parseInt(String(value).replace(/[^0-9]/g, ''), 10);
  return Number.isNaN(n) ? 0 : n;
}

/** 17000000 -> "KES 17M" */
export function formatKES(n: number): string {
  if (!n) return 'KES 0';
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `KES ${m >= 10 ? Math.round(m) : m.toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (n >= 1_000) return `KES ${Math.round(n / 1000)}K`;
  return `KES ${n.toLocaleString()}`;
}

/** 17000000 -> "KES 17,000,000" */
export function formatFullKES(n: number): string {
  return `KES ${n.toLocaleString()}`;
}

function safeDate(iso?: string | null): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "Sat, 14 Dec 2026 – 18:00" */
export function formatDeadline(iso?: string | null): string {
  const d = safeDate(iso);
  if (!d) return 'TBA';
  const date = d.toLocaleDateString('en-KE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${date} – ${time}`;
}

/** "14 Dec, 2026" */
export function shortDate(iso?: string | null): string {
  const d = safeDate(iso);
  if (!d) return 'TBA';
  return d.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "2d 4h left" / "Closed" */
export function countdownLabel(iso?: string | null): string {
  const d = safeDate(iso);
  if (!d) return 'TBA';
  const diff = d.getTime() - Date.now();
  if (diff <= 0) return 'Closed';
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${mins}m left`;
}

export const PICK_STYLE: Record<string, string> = {
  '1': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  'X': 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
  '2': 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  '1X': 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  'X2': 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  '12': 'bg-violet-500/15 text-violet-300 border-violet-500/30',
};

/** "Man City to win" style label for a pick. */
export function pickText(pick: string | undefined, home: string, away: string): string {
  if (!pick) return 'No pick';
  if (pick === '1') return `${home} to win`;
  if (pick === '2') return `${away} to win`;
  if (pick === 'X') return 'Draw';
  return `${pick} double chance`;
}

/** "Mega Jackpot" from "SportPesa Mega Jackpot" */
export function jackpotTypeName(title: string, bookmakerName: string): string {
  const rest = title.replace(bookmakerName, '').replace(/jackpot/i, '').replace(/\s+/g, ' ').trim();
  return rest ? `${rest} Jackpot` : 'Jackpot';
}
