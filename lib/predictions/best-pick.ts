/**
 * Best-outcome engine.
 *
 * One shared rule for "what do we predict" everywhere on the site: scan every
 * market a fixture has, remove the bookmaker margin, and rank the outcomes by
 * probability, how engaging the market is for this match profile, and the odds
 * value window. The first result is the pick we publish.
 */

export interface BestPickOutcome {
  name: string;
  price: number;
  point?: number;
}

export interface BestPickMarket {
  key?: string;
  name: string;
  outcomes: BestPickOutcome[];
  isDerived?: boolean;
}

export interface SmartPick {
  /** Raw outcome name, for example '1', 'Over', 'Yes'. */
  pick: string;
  /** Human label, for example 'Arsenal to Win' or 'Over 2.5'. */
  label: string;
  /** Human market name, for example 'Match Winner' or 'BTTS'. */
  market: string;
  /** 0-100. */
  confidence: number;
  /** Price of the picked outcome, in decimal odds. */
  price: number;
  /** One sentence that explains the pick. */
  rationale: string;
}

type MarketOutcome = BestPickOutcome;
type MatchMarket = BestPickMarket;


/**
 * Parse a form string like "WWDLW" into a 0-1 score.
 * Most recent result weighted highest. W=3pts, D=1pt, L=0pts.
 */
export function parseFormScore(form: string | undefined): number {
  if (!form) return 0.5;
  const chars = form.replace(/[^WwDdLl]/g, '').slice(-5).toUpperCase().split('');
  if (chars.length === 0) return 0.5;
  let pts = 0;
  let maxPts = 0;
  chars.forEach((c, i) => {
    const w = 1 + i * 0.3;
    maxPts += 3 * w;
    if (c === 'W') pts += 3 * w;
    else if (c === 'D') pts += 1 * w;
  });
  return maxPts > 0 ? Math.min(pts / maxPts, 1) : 0.5;
}

/**
 * Evaluate ALL available API markets and return up to 4 ranked picks for THIS
 * specific match profile, best pick first. The algorithm:
 *  1. Scans every market the API provides
 *  2. Computes margin-free implied probabilities for each outcome
 *  3. Applies a match-profile bonus/penalty so the market shown is actually
 *     interesting for the match type (strong fav → Match Winner / Handicap;
 *     low-scoring expectation → Under; high-scoring → BTTS / Over 2.5;
 *     tight match → Corners / HT Result). Over 1.5, DC and generic markets
 *     are demoted so they only appear when genuinely the best choice.
 *  4. Falls back to a form-adjusted 1X2 when no API markets are present.
 */
export function computeSmartPick(
  odds: { home: number; draw?: number; away: number },
  homeTeam: string,
  awayTeam: string,
  markets?: MatchMarket[],
  homeForm?: string,
  awayForm?: string,
  sport?: string,
): SmartPick[] {
  // ── Shared probability decomposition ─────────────────────────────────────
  const rawH = 1 / Math.max(odds.home, 1.01);
  const rawD = odds.draw ? 1 / Math.max(odds.draw, 1.01) : 0;
  const rawA = 1 / Math.max(odds.away, 1.01);
  const rawTotal = rawH + rawD + rawA || 1;
  const nH = rawH / rawTotal;
  const nA = rawA / rawTotal;

  // Form-adjusted expected goals — drives the "low/high scoring" profile flag
  const hFS = parseFormScore(homeForm);
  const aFS = parseFormScore(awayForm);
  const homeGoalShare = Math.min(0.80, Math.max(0.35, 0.50 + (nH - 0.33) * 0.65));
  const λH = 2.65 * homeGoalShare * (0.82 + 0.36 * hFS);
  const λA = 2.65 * (1 - homeGoalShare) * (0.82 + 0.36 * aFS);
  const expectedGoals = λH + λA;

  // Match profile flags
  const strongFav    = Math.max(nH, nA) > 0.57;
  const veryStrongFav = Math.max(nH, nA) > 0.66;
  const tightMatch   = Math.abs(nH - nA) < 0.13;
  const lowGoals     = expectedGoals < 2.05;
  const highGoals    = expectedGoals > 3.05;

  const _sportNorm = (sport || '').toLowerCase().replace(/[\s_-]/g, '');
  const noDrawSport = new Set([
    'basketball', 'tennis', 'baseball', 'hockey', 'icehockey', 'mma', 'boxing',
    'americanfootball', 'nfl', 'nba', 'mlb', 'nhl', 'volleyball', 'darts', 'snooker', 'esports',
  ]).has(_sportNorm);
  const isHockey = _sportNorm === 'icehockey' || _sportNorm === 'hockey' || _sportNorm === 'nhl';

  function totalsUnit(): string {
    if (_sportNorm === 'basketball' || _sportNorm === 'nba') return 'Points';
    if (_sportNorm === 'baseball' || _sportNorm === 'mlb') return 'Runs';
    if (_sportNorm === 'americanfootball' || _sportNorm === 'nfl') return 'Points';
    if (_sportNorm === 'tennis') return 'Games';
    if (_sportNorm === 'volleyball') return 'Points';
    return 'Goals';
  }

  // Remove bookmaker margin and return normalised per-outcome probabilities
  function marginFreeProbs(outcomes: MarketOutcome[]): Array<MarketOutcome & { prob: number }> {
    const valid = outcomes.filter(o => o.price > 1.01);
    if (valid.length < 2) return [];
    const vig = valid.reduce((s, o) => s + 1 / o.price, 0);
    return valid.map(o => ({ ...o, prob: (1 / o.price) / vig }));
  }

  // Map API market key → human-readable category label (sport-aware)
  function mktCategory(key: string, name: string): string {
    const k = key.toLowerCase();
    const u = totalsUnit();
    if (k === 'h2h') return 'Match Winner';
    if (k === 'spreads') return noDrawSport && !isHockey ? 'Point Spread' : 'Asian Handicap';
    if (k === 'asian_handicap') return 'Asian Handicap';
    if (k === 'double_chance') return 'Double Chance';
    if (k === 'dnb' || k === 'draw_no_bet') return 'Draw No Bet';
    if (k === 'btts') return 'BTTS';
    if (k === 'btts_and_result') return 'BTTS & Result';
    if (k === 'ht_ft') return 'HT/FT';
    if (k === 'h2h_1h' || k === 'h2h_ht' || k === 'ht_result') return 'HT Result';
    if (k === 'h2h_regulation') return 'Regulation Result';
    if (k === 'odd_even_goals') return 'Odd/Even Goals';
    if (k === 'exact_goals') return 'Exact Goals';
    if (k === 'correct_score') return 'Correct Score';
    if (k === 'win_to_nil') return 'Win to Nil';
    if (k === 'first_team_to_score') return 'First to Score';
    if (k === 'goal_first_half') return '1st Half Goal';
    if (k.startsWith('clean_sheet')) return 'Clean Sheet';
    if (/totals_0[_-]5/.test(k) || (k === 'totals' && name.includes('0.5'))) return `O/U 0.5 ${u}`;
    if (/totals_1[_-]5/.test(k) || (k === 'totals' && name.includes('1.5'))) return `O/U 1.5 ${u}`;
    if (/totals_2[_-]5/.test(k) || (k === 'totals' && name.includes('2.5'))) return `O/U 2.5 ${u}`;
    if (/totals_3[_-]5/.test(k) || (k === 'totals' && name.includes('3.5'))) return `O/U 3.5 ${u}`;
    if (/totals_4[_-]5/.test(k) || (k === 'totals' && name.includes('4.5'))) return `O/U 4.5 ${u}`;
    if (k === 'totals_1h' || k === 'totals_h1') return `1st Half ${u}`;
    if (k === 'totals_2h' || k === 'totals_h2') return `2nd Half ${u}`;
    if (k.startsWith('corners_')) return 'Corners';
    if (k.startsWith('corners_total') || k === 'corners') return 'Corners';
    if (k.startsWith('race_corners')) return 'Corners Race';
    if (k.startsWith('totals_1q')) return `1st Qtr ${u}`;
    if (k.startsWith('totals_')) return `Total ${u}`;
    if (k === 'totals') return `Total ${u}`;
    return name || key;
  }

  // Soccer-only market categories — not valid for no-draw sports (basketball, baseball, tennis…)
  // Ice hockey keeps Goals markets but drops draw-specific ones
  const SOCCER_ONLY_CATS = new Set([
    'Double Chance', 'Draw No Bet', 'BTTS', 'BTTS & Result', 'HT/FT', 'Correct Score',
    'Win to Nil', 'Clean Sheet', 'Odd/Even Goals', '1st Half Goal', 'HT Result',
    'O/U 0.5 Goals', 'O/U 1.5 Goals', 'O/U 2.5 Goals', 'O/U 3.5 Goals', 'O/U 4.5 Goals',
    '1st Half Goals', '2nd Half Goals', 'Total Goals',
  ]);
  const HOCKEY_INVALID_CATS = new Set([
    'Double Chance', 'BTTS & Result', 'HT/FT', 'Correct Score', 'Win to Nil', 'Odd/Even Goals',
  ]);

  // Normalise generic "Home"/"Away" outcome names to team names
  function outcomeLabel(name: string): string {
    const n = name.toLowerCase().trim();
    if (n === 'home') return homeTeam.split(' ')[0];
    if (n === 'away') return awayTeam.split(' ')[0];
    return name;
  }

  interface Candidate {
    pick: string;
    label: string;
    market: string;
    confidence: number;
    price: number;
  }
  const candidates: Candidate[] = [];

  // ── 1. Scan EVERY market the API provided ───────────────────────────────
  if (markets && markets.length > 0) {
    for (const mkt of markets) {
      const key = (mkt.key || '').toLowerCase();
      const outcomes = mkt.outcomes || [];
      if (outcomes.length < 2) continue;

      // Skip near-certainty markets (any outcome priced below 1.10 is trivial)
      if (outcomes.some(o => o.price < 1.10)) continue;

      const probs = marginFreeProbs(outcomes);
      if (probs.length < 2) continue;

      // Best outcome = highest margin-free implied probability
      const best = probs.reduce((a, b) => b.prob > a.prob ? b : a);
      const conf = Math.round(best.prob * 100);
      if (conf < 50) continue; // below coin-flip — not a pick

      const category = mktCategory(key, mkt.name);

      // Skip markets that are inappropriate for this sport
      if (noDrawSport) {
        if (!isHockey && SOCCER_ONLY_CATS.has(category)) continue;
        if (isHockey && HOCKEY_INVALID_CATS.has(category)) continue;
      }

      const label = outcomeLabel(best.name);

      // De-duplicate: keep only the highest-confidence candidate per category
      const idx = candidates.findIndex(c => c.market === category);
      const entry: Candidate = { pick: best.name, label, market: category, confidence: conf, price: best.price };
      if (idx >= 0) {
        if (conf > candidates[idx].confidence) candidates[idx] = entry;
      } else {
        candidates.push(entry);
      }
    }
  }

  // ── 2. Form-adjusted 1X2 fallback — always computed from main odds ───────
  {
    const adj = (base: number, fs: number, adv = 0) => (base / rawTotal) * (0.80 + 0.4 * fs) + adv;
    const adjH = adj(rawH, hFS, 0.05);
    const adjA = adj(rawA, aFS);
    const adjD = rawD > 0 ? (rawD / rawTotal) * 0.90 : 0;
    const adjT = adjH + adjA + adjD;
    const h = adjH / adjT, a = adjA / adjT, d = adjD / adjT;
    const max = Math.max(h, d, a);
    const conf = Math.round(max * 100);

    const existing = candidates.findIndex(c => c.market === 'Match Winner');
    if (existing < 0 || candidates[existing].confidence < conf) {
      const entry: Candidate =
        h === max ? { pick: '1', label: `${homeTeam.split(' ')[0]} to Win`, market: 'Match Winner', confidence: conf, price: odds.home }
        : d === max && odds.draw && !noDrawSport ? { pick: 'X', label: 'Draw', market: 'Match Winner', confidence: conf, price: odds.draw ?? 3 }
        : { pick: '2', label: `${awayTeam.split(' ')[0]} to Win`, market: 'Match Winner', confidence: conf, price: odds.away };
      if (existing >= 0) candidates[existing] = entry;
      else candidates.push(entry);
    }
  }

  if (candidates.length === 0) return [];

  // ── 3. Multiplier-based scoring — surfaces the genuinely best market ──────
  //
  // Problem with additive bonuses: OV 1.5 at 80% conf + (-14) = 66, which still
  // beats most interesting markets. A multiplier fixes this: OV 1.5 at 80% × 0.52
  // = 41.6 and can NEVER win. Win to Nil at 55% × 1.25 + 18 (strong fav) + 5
  // (odds) = 91.75, correctly surfacing a match-specific, engaging market.
  //
  // INTEREST multipliers encode "how engaging/specific is this market type?"
  const INTEREST: Record<string, number> = {
    'Win to Nil':     1.28,  // match-specific, compelling
    'Asian Handicap': 1.22,  // shows the handicap line the model chose
    'Clean Sheet':    1.20,  // team-specific proposition
    'Draw No Bet':    1.06,  // useful for moderate favourites only
    'First to Score': 1.12,  // engaging in-game narrative
    'O/U 3.5 Goals':  1.10,  // rarer line — more signal when it fires
    'O/U 2.5 Goals':  1.06,  // standard but match-specific
    'BTTS':           1.04,  // depends on expected goals model
    'Match Winner':   1.00,  // baseline
    'HT Result':      0.95,
    'Corners':        0.94,
    'Corners Race':   0.88,
    '1st Half Goals': 0.86,
    '2nd Half Goals': 0.86,
    'O/U 4.5 Goals':  0.94,
    'Total Goals':    0.90,
    'Regulation Result': 0.90,
    'BTTS & Result':  0.80,
    'HT/FT':          0.76,
    'Correct Score':  0.74,  // usually low-confidence, but interesting when it isn't
    'Double Chance':  0.70,  // boring — offers no real value over DNB
    'Exact Goals':    0.68,
    '1st Half Goal':  0.65,
    'O/U 1.5 Goals':  0.50,  // true for ~80% of soccer — almost no signal
    'O/U 0.5 Goals':  0.28,  // near-certainty — meaningless as a tip
    'Odd/Even Goals': 0.32,  // permanently ~50/50 — no edge ever
  };

  function pickScore(c: Candidate): number {
    const m = c.market;
    const p = c.pick.toLowerCase();
    const multiplier = INTEREST[m] ?? 1.00;

    // Match-fit bonus: extra points when this market is particularly relevant
    // to what makes this specific game interesting.
    let fit = 0;

    if (m === 'Win to Nil') {
      // Compelling only when a real team wins to nil — not when "Neither" wins
      const isCleanSweep = p !== 'neither' && p !== 'no' && p !== 'neither team';
      if (isCleanSweep && veryStrongFav) fit = 20;
      else if (isCleanSweep && strongFav)  fit = 9;
      else if (!isCleanSweep)              fit = -18; // "Neither" fires in most matches — suppress
      else                                 fit = -18;
    } else if (m === 'Clean Sheet') {
      // "Yes" = specific team keeps a clean sheet — match-specific story
      // "No"  = at least one team concedes — true in ~75% of matches, near useless
      const isYes = p === 'yes';
      if (isYes && veryStrongFav) fit = 20;
      else if (isYes && strongFav)  fit = 9;
      else if (isYes)               fit = 0;
      else                          fit = -20; // "No clean sheet" is as common as Under 3.5
    } else if (m === 'Asian Handicap') {
      // Best when there is a clear favourite; handicap line is already match-specific
      if (veryStrongFav) fit = 16;
      else if (strongFav)  fit = 9;
      else if (tightMatch) fit = -4;
      else                 fit = 4;
    } else if (m === 'Draw No Bet') {
      // Sweet-spot: moderate favourite where draw risk is real (55–65% win prob)
      // For very strong favs, Match Winner / Asian Handicap is the better story
      if (veryStrongFav)   fit = -8; // dominant team — draw risk is small, just back them to win
      else if (strongFav)  fit = 16; // moderate fav (57–66%) — ideal DNB territory
      else if (tightMatch) fit = -4; // too close to call — Corners/BTTS beat DNB here
      else                 fit = 4;
    } else if (m === 'First to Score') {
      // Better signal in high-scoring, open games
      if (highGoals) fit = 10;
      else            fit = 5;
    } else if (m === 'Match Winner') {
      // Stronger for clear results; for tight matches other markets are better
      if (veryStrongFav) fit = 12;
      else if (strongFav)  fit = 7;
    } else if (m === 'BTTS') {
      if (p === 'yes' && highGoals)                 fit = 12;
      else if (p === 'yes')                          fit = 4;
      else if (p === 'no' && (lowGoals || veryStrongFav)) fit = 10;
    } else if (p.startsWith('under')) {
      // Under lines: penalise by how commonly they occur.
      // Under 4.5 fires ~85% of games, Under 3.5 ~70% — near meaningless.
      // Only Under 2.5 (fires ~52%) carries real predictive value.
      if (m === 'O/U 4.5 Goals' || m === 'Total Goals') {
        fit = lowGoals ? 2 : -18; // almost always true — suppress heavily
      } else if (m === 'O/U 3.5 Goals') {
        fit = lowGoals ? 6 : -16; // fires 70% of games — suppress unless genuinely low-scoring
      } else {
        // Under 2.5, Under 1.5, etc. — meaningful lines
        if (lowGoals)        fit = 16;
        else if (!highGoals) fit = 4;
        else                 fit = -4;
      }
    } else if (p.startsWith('over') && (m === 'O/U 2.5 Goals' || m === 'O/U 3.5 Goals')) {
      if (highGoals) fit = 14;
      else            fit = 3;
    } else if (m === 'Corners' || m === 'HT Result') {
      if (tightMatch) fit = 8;
    }

    // Odds bonus: reward picks in the 1.25–2.80 "value" window
    // (not too short to be boring, not so long it's a lottery)
    const oddsBonus = c.price >= 1.25 && c.price <= 2.80 ? 6
                    : c.price > 2.80 && c.price <= 4.00 ? 2
                    : 0;

    return c.confidence * multiplier + fit + oddsBonus;
  }

  candidates.sort((a, b) => {
    const sa = pickScore(a);
    const sb = pickScore(b);
    return sb !== sa ? sb - sa : b.price - a.price;
  });

  // Prefer picks with real betting value (odds ≥ 1.22); return top 4
  const interesting = candidates.filter(c => c.price >= 1.22);
  const ranked = interesting.length > 0 ? interesting : candidates;
  const topCandidates = ranked.slice(0, 4);
  if (topCandidates.length === 0) return [];

  // ── Build "Why this pick?" rationale for each candidate ───────────────────
  const domName  = nH > nA ? homeTeam.split(' ')[0] : awayTeam.split(' ')[0];
  const domProb  = Math.round(Math.max(nH, nA) * 100);
  const eg       = expectedGoals.toFixed(1);

  function buildRationale(picked: Candidate): string {
    const mk = picked.market;
    const pl = picked.pick.toLowerCase();
    if (mk === 'Asian Handicap') {
      return veryStrongFav
        ? `${domName} are heavy favourites (${domProb}%) — the handicap line levels the field while keeping them likely to cover at ${picked.confidence}%.`
        : `The handicap balances the field — ${domName} should cover at ${picked.confidence}% probability.`;
    }
    if (mk === 'Draw No Bet') return `${domName} are the more likely winner but the draw is a real risk. Draw No Bet removes it while keeping solid value.`;
    if (mk === 'BTTS') return highGoals
      ? `Both sides scoring freely — ${eg} goals projected. Both to Score is the smart play.`
      : `Both teams carry a goal threat. Both to Score offers good value here.`;
    if (mk.includes('O/U') && pl.startsWith('under')) return `Defensively disciplined match — only ${eg} goals projected, making the Under the value pick.`;
    if (mk.includes('O/U') && pl.startsWith('over')) return highGoals
      ? `Both attacks in form — ${eg} goals expected, favouring the Over.`
      : `Both teams need a result — expect an open game with ${eg} goals projected.`;
    if (mk === 'Match Winner') {
      if (veryStrongFav) return `${domName} are a heavy favourite at ${domProb}% win probability — clear market edge.`;
      if (strongFav) return `${domName} hold a clear advantage at ${domProb}% — Match Winner is the most efficient pick.`;
      if (tightMatch) return `Closely matched sides — ${picked.label} is the model's pick at ${picked.confidence}%.`;
      return `${domName} have a ${domProb}% edge — Match Winner is the best available pick.`;
    }
    if (mk === 'Double Chance') return `Tight contest — Double Chance covers two of three outcomes, protecting against the draw.`;
    if (mk === 'Win to Nil') return `${domName} are dominant with a solid defence — a clean-sheet victory is the pick.`;
    if (mk === 'Clean Sheet') return `${domName} have been keeping clean sheets and face a low-threat attack.`;
    if (mk === 'HT Result') return `Teams are most decisive early — first-half result carries good value for this fixture.`;
    if (mk === 'First to Score') return `${domName} have been opening the scoring consistently — First to Score offers good value.`;
    if (mk === 'Corners') return tightMatch
      ? `Tight match with both sides pressing forward — corners market is live.`
      : `${domName} likely to dominate possession and win the set-piece battle.`;
    return veryStrongFav
      ? `${domName} are heavily favoured (${domProb}%) — this market reflects their clear edge.`
      : `This market offers the best risk-adjusted value at ${picked.confidence}% probability.`;
  }

  return topCandidates.map(picked => ({
    pick: picked.pick,
    label: picked.label,
    market: picked.market,
    confidence: Math.min(picked.confidence, 95),
    price: picked.price,
    rationale: buildRationale(picked),
  }));
}

/** The single best pick for a fixture, or null when there is no usable market. */
export function getBestPick(
  odds: { home: number; draw?: number; away: number } | undefined | null,
  homeTeam: string,
  awayTeam: string,
  markets?: MatchMarket[],
  homeForm?: string,
  awayForm?: string,
  sport?: string,
): SmartPick | null {
  if (!odds) {
    const fromMarkets = markets?.length
      ? computeSmartPick({ home: 2, draw: 3.4, away: 3 }, homeTeam, awayTeam, markets, homeForm, awayForm, sport)
      : []
    return fromMarkets[0] ?? null
  }
  const picks = computeSmartPick(odds, homeTeam, awayTeam, markets, homeForm, awayForm, sport)
  return picks[0] ?? null
}
