// Challenges store — DB-first (MySQL `challenges` table).
// Each challenge is tied to ONE real match from the site's matches cache.
// File/memory fallback when DB is unavailable.

import { query, execute, getPool } from './db';
import { getFakeTipsters, isFakeUserId } from './fake-tipsters';
import { getBalance, debit, credit } from './wallet-store';
import { pickOptionsForSport, evaluatePick, parsePicks, calcPoints, maxPoints } from './challenge-picks';
export type { PickSelection } from './challenge-picks';

export { isFakeUserId };
export { pickOptionsForSport, evaluatePick, parsePicks, calcPoints, maxPoints };

export const PLATFORM_WALLET_ID = 0;

// ─── Types ────────────────────────────────────────────────────────────────────

export type ChallengeStatus = 'pending' | 'active' | 'settled' | 'cancelled';
export type EscrowStatus = 'none' | 'challenger_locked' | 'both_locked' | 'settled' | 'refunded';

export interface MatchSnapshot {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string | null;
  awayLogo?: string | null;
  league: string;
  sport: string;
  kickoff?: string | null;
  homeScore?: number | null;
  awayScore?: number | null;
  status?: string;
  odds?: { home: number; draw: number; away: number } | null;
}

export interface ChallengeParticipant {
  userId: number;
  username: string;
  displayName: string;
  avatar: string | null;
  tips: number;
  won: number;
  lost: number;
  streak: number;
  roi: number;
  isFake: boolean;
}

export interface Challenge {
  id: number;
  matchId: string;
  matchHomeTeam: string;
  matchAwayTeam: string;
  matchHomeLogo: string | null;
  matchAwayLogo: string | null;
  matchLeague: string;
  matchSport: string;
  matchKickoff: string | null;
  matchStatus: string;
  challengerId: number;
  challengedId: number | null;
  challengerPick: string;          // raw JSON string in DB (parse with parsePicks)
  challengedPick: string | null;   // raw JSON string in DB
  challengerPicks: import('./challenge-picks').PickSelection[];
  challengedPicks: import('./challenge-picks').PickSelection[];
  stakeKes: number;
  platformFeePct: number;
  status: ChallengeStatus;
  escrowStatus: EscrowStatus;
  isFake: boolean;
  winnerId: number | null;
  drawRefunded: boolean;
  isPublic: boolean;
  watchers: number;
  challengerVotes: number;
  opponentVotes: number;
  challenger: ChallengeParticipant | null;
  challenged: ChallengeParticipant | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateChallengeInput {
  matchId: string;
  matchSnapshot: MatchSnapshot;
  challengerId: number;
  challengerPick?: string;        // legacy single-pick string
  challengerPicks?: import('./challenge-picks').PickSelection[];  // preferred multi-pick array
  challengedId?: number | null;
  stakeKes?: number;
  isPublic?: boolean;
  isFake?: boolean;
}

// ─── DB migration ─────────────────────────────────────────────────────────────

function hasDb(): boolean {
  return !!getPool();
}

async function runMigration(): Promise<void> {
  if (!hasDb()) return;
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS challenges (
        id INT AUTO_INCREMENT PRIMARY KEY,
        match_id VARCHAR(200) NOT NULL DEFAULT '',
        match_home_team VARCHAR(150) NOT NULL DEFAULT '',
        match_away_team VARCHAR(150) NOT NULL DEFAULT '',
        match_home_logo TEXT NULL,
        match_away_logo TEXT NULL,
        match_league VARCHAR(200) NOT NULL DEFAULT '',
        match_sport VARCHAR(60) NOT NULL DEFAULT 'football',
        match_kickoff DATETIME NULL,
        match_status VARCHAR(30) NOT NULL DEFAULT 'scheduled',
        challenger_id INT NOT NULL,
        challenged_id INT NULL,
        challenger_pick VARCHAR(500) NOT NULL DEFAULT '',
        challenged_pick VARCHAR(500) NULL,
        stake_kes INT NOT NULL DEFAULT 0,
        platform_fee_pct INT NOT NULL DEFAULT 10,
        status VARCHAR(30) NOT NULL DEFAULT 'pending',
        escrow_status VARCHAR(30) NOT NULL DEFAULT 'none',
        is_fake TINYINT(1) NOT NULL DEFAULT 0,
        winner_id INT NULL,
        draw_refunded TINYINT(1) NOT NULL DEFAULT 0,
        is_public TINYINT(1) NOT NULL DEFAULT 1,
        watchers INT NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_status (status),
        INDEX idx_match_id (match_id),
        INDEX idx_challenger (challenger_id),
        INDEX idx_fake (is_fake)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `, []);
  } catch { /* table exists */ }

  // Add any missing columns (ignore ER_DUP_FIELDNAME = errno 1060)
  const alters = [
    `ALTER TABLE challenges ADD COLUMN match_home_logo TEXT NULL`,
    `ALTER TABLE challenges ADD COLUMN match_away_logo TEXT NULL`,
    `ALTER TABLE challenges ADD COLUMN match_home_team VARCHAR(150) NOT NULL DEFAULT ''`,
    `ALTER TABLE challenges ADD COLUMN match_away_team VARCHAR(150) NOT NULL DEFAULT ''`,
    `ALTER TABLE challenges ADD COLUMN match_league VARCHAR(200) NOT NULL DEFAULT ''`,
    `ALTER TABLE challenges ADD COLUMN match_sport VARCHAR(60) NOT NULL DEFAULT 'football'`,
    `ALTER TABLE challenges ADD COLUMN match_kickoff DATETIME NULL`,
    `ALTER TABLE challenges ADD COLUMN match_status VARCHAR(30) NOT NULL DEFAULT 'scheduled'`,
    `ALTER TABLE challenges ADD COLUMN challenged_pick VARCHAR(500) NULL`,
    `ALTER TABLE challenges MODIFY COLUMN challenger_pick VARCHAR(500) NOT NULL DEFAULT ''`,
    `ALTER TABLE challenges MODIFY COLUMN challenged_pick VARCHAR(500) NULL`,
    `ALTER TABLE challenges ADD COLUMN stake_kes INT NOT NULL DEFAULT 0`,
    `ALTER TABLE challenges ADD COLUMN platform_fee_pct INT NOT NULL DEFAULT 10`,
    `ALTER TABLE challenges ADD COLUMN escrow_status VARCHAR(30) NOT NULL DEFAULT 'none'`,
    `ALTER TABLE challenges ADD COLUMN is_fake TINYINT(1) NOT NULL DEFAULT 0`,
    `ALTER TABLE challenges ADD COLUMN winner_id INT NULL`,
    `ALTER TABLE challenges ADD COLUMN draw_refunded TINYINT(1) NOT NULL DEFAULT 0`,
    `ALTER TABLE challenges ADD COLUMN is_public TINYINT(1) NOT NULL DEFAULT 1`,
    `ALTER TABLE challenges ADD COLUMN watchers INT NOT NULL DEFAULT 0`,
    `ALTER TABLE challenges ADD COLUMN challenged_id INT NULL`,
  ];
  for (const sql of alters) {
    try { await query(sql, []); } catch { /* column exists */ }
  }
}

const gMigrated = globalThis as { __challengesMigrated?: boolean };
async function ensureMigrated(): Promise<void> {
  if (gMigrated.__challengesMigrated) return;
  await runMigration();
  gMigrated.__challengesMigrated = true;
}

// ─── File fallback ────────────────────────────────────────────────────────────

interface FileStore { challenges: Challenge[]; nextId: number }
const gf = globalThis as { __challengesFile?: FileStore };

function loadFile(): FileStore {
  if (gf.__challengesFile && gf.__challengesFile.challenges.length > 0) return gf.__challengesFile;
  try {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const p = path.join(process.cwd(), '.local', 'data', 'challenges.json');
    if (fs.existsSync(p)) {
      const raw = JSON.parse(fs.readFileSync(p, 'utf-8')) as FileStore;
      gf.__challengesFile = { challenges: raw.challenges || [], nextId: raw.nextId || 1 };
      return gf.__challengesFile;
    }
  } catch { /* ignore */ }
  if (!gf.__challengesFile) gf.__challengesFile = { challenges: [], nextId: 1 };
  return gf.__challengesFile;
}

function persistFile(): void {
  try {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const dir = path.join(process.cwd(), '.local', 'data');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'challenges.json'), JSON.stringify(gf.__challengesFile, null, 2), 'utf-8');
  } catch { /* ignore */ }
}

// ─── Pick evaluation ──────────────────────────────────────────────────────────

// evaluatePick and pickOptionsForSport are re-exported from ./challenge-picks (client-safe).

// ─── Participant builder ───────────────────────────────────────────────────────

async function buildParticipant(userId: number | null): Promise<ChallengeParticipant | null> {
  if (userId === null) return null;
  if (isFakeUserId(userId)) {
    const ft = getFakeTipsters().find(f => f.id === userId);
    if (ft) return { userId: ft.id, username: ft.username, displayName: ft.displayName, avatar: ft.avatar, tips: ft.totalTips, won: ft.wonTips, lost: ft.lostTips, streak: ft.streak, roi: ft.roi, isFake: true };
    return { userId, username: `tipster${userId}`, displayName: `Tipster ${userId}`, avatar: null, tips: 0, won: 0, lost: 0, streak: 0, roi: 0, isFake: true };
  }
  if (hasDb()) {
    try {
      const { rows } = await query<{
        id: number; username: string; display_name: string; avatar_url: string | null;
        total_tips: number; won_tips: number; lost_tips: number; streak: number; roi: number;
      }>(
        `SELECT u.id, u.username, u.display_name, u.avatar_url,
          COALESCE(tp.total_tips,0) AS total_tips, COALESCE(tp.won_tips,0) AS won_tips,
          COALESCE(tp.lost_tips,0) AS lost_tips, COALESCE(tp.streak,0) AS streak, COALESCE(tp.roi,0) AS roi
         FROM users u LEFT JOIN tipster_profiles tp ON tp.user_id = u.id WHERE u.id = ?`, [userId]
      );
      if (rows.length) {
        const r = rows[0];
        return { userId: r.id, username: r.username, displayName: r.display_name || r.username, avatar: r.avatar_url, tips: r.total_tips, won: r.won_tips, lost: r.lost_tips, streak: r.streak, roi: Number(r.roi), isFake: false };
      }
    } catch { /* fallback */ }
  }
  return { userId, username: `user${userId}`, displayName: `User #${userId}`, avatar: null, tips: 0, won: 0, lost: 0, streak: 0, roi: 0, isFake: false };
}

function rowToChallenge(
  row: Record<string, unknown>,
  challenger: ChallengeParticipant | null,
  challenged: ChallengeParticipant | null,
  challengerVotes = 0,
  opponentVotes = 0,
): Challenge {
  const challengerPickRaw = String(row.challenger_pick || '');
  const challengedPickRaw = row.challenged_pick ? String(row.challenged_pick) : null;
  return {
    id: Number(row.id),
    matchId: String(row.match_id || ''),
    matchHomeTeam: String(row.match_home_team || ''),
    matchAwayTeam: String(row.match_away_team || ''),
    matchHomeLogo: row.match_home_logo ? String(row.match_home_logo) : null,
    matchAwayLogo: row.match_away_logo ? String(row.match_away_logo) : null,
    matchLeague: String(row.match_league || ''),
    matchSport: String(row.match_sport || 'football'),
    matchKickoff: row.match_kickoff
      ? (row.match_kickoff instanceof Date
          ? row.match_kickoff.toISOString()
          : String(row.match_kickoff))
      : null,
    matchStatus: String(row.match_status || 'scheduled'),
    challengerId: Number(row.challenger_id),
    challengedId: row.challenged_id ? Number(row.challenged_id) : null,
    challengerPick: challengerPickRaw,
    challengedPick: challengedPickRaw,
    challengerPicks: parsePicks(challengerPickRaw),
    challengedPicks: parsePicks(challengedPickRaw),
    stakeKes: Number(row.stake_kes || row.stake || 0),
    platformFeePct: Number(row.platform_fee_pct || 10),
    status: (row.status as ChallengeStatus) || 'pending',
    escrowStatus: (row.escrow_status as EscrowStatus) || 'none',
    isFake: Boolean(Number(row.is_fake)),
    winnerId: row.winner_id ? Number(row.winner_id) : null,
    drawRefunded: Boolean(Number(row.draw_refunded)),
    isPublic: row.is_public !== undefined ? Boolean(Number(row.is_public)) : true,
    watchers: Number(row.watchers || 0),
    challengerVotes,
    opponentVotes,
    challenger,
    challenged,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || row.created_at || ''),
  };
}

// ─── Core CRUD ────────────────────────────────────────────────────────────────

export async function getChallenges(status?: 'all' | ChallengeStatus): Promise<Challenge[]> {
  await ensureMigrated();
  if (hasDb()) {
    try {
      let sql = `SELECT * FROM challenges`;
      const params: unknown[] = [];
      if (status && status !== 'all') {
        sql += ` WHERE status = ?`;
        params.push(status);
      } else {
        sql += ` WHERE status != 'cancelled'`;
      }
      sql += ` ORDER BY created_at DESC LIMIT 100`;
      const { rows } = await query<Record<string, unknown>>(sql, params);

      // Batch-fetch vote counts for all returned challenges
      const ids = rows.map(r => Number(r.id));
      const voteMap = new Map<number, { challenger: number; opponent: number }>();
      if (ids.length > 0) {
        try {
          const { rows: vrows } = await query<{ challenge_id: number; side: string; cnt: number }>(
            `SELECT challenge_id, side, COUNT(*) as cnt FROM community_votes WHERE challenge_id IN (${ids.map(() => '?').join(',')}) GROUP BY challenge_id, side`,
            ids,
          );
          for (const vr of vrows) {
            if (!voteMap.has(vr.challenge_id)) voteMap.set(vr.challenge_id, { challenger: 0, opponent: 0 });
            const entry = voteMap.get(vr.challenge_id)!;
            if (vr.side === 'challenger') entry.challenger = Number(vr.cnt);
            else if (vr.side === 'opponent') entry.opponent = Number(vr.cnt);
          }
        } catch { /* votes not critical */ }
      }

      return Promise.all(rows.map(async r => {
        const id = Number(r.id);
        const votes = voteMap.get(id) || { challenger: 0, opponent: 0 };
        const [ch, op] = await Promise.all([
          buildParticipant(Number(r.challenger_id)),
          r.challenged_id ? buildParticipant(Number(r.challenged_id)) : Promise.resolve(null),
        ]);
        return rowToChallenge(r, ch, op, votes.challenger, votes.opponent);
      }));
    } catch (e) { console.error('[getChallenges]', e); }
  }
  const fs = loadFile();
  const list = status && status !== 'all' ? fs.challenges.filter(c => c.status === status) : fs.challenges.filter(c => c.status !== 'cancelled');
  return Promise.all(list.map(async c => {
    const [ch, op] = await Promise.all([buildParticipant(c.challengerId), buildParticipant(c.challengedId)]);
    return { ...c, challengerVotes: c.challengerVotes || 0, opponentVotes: c.opponentVotes || 0, challenger: ch, challenged: op };
  }));
}

export async function getChallengeById(id: number): Promise<Challenge | null> {
  await ensureMigrated();
  if (hasDb()) {
    try {
      const { rows } = await query<Record<string, unknown>>(`SELECT * FROM challenges WHERE id = ?`, [id]);
      if (!rows.length) return null;
      const r = rows[0];
      const [ch, op] = await Promise.all([
        buildParticipant(Number(r.challenger_id)),
        r.challenged_id ? buildParticipant(Number(r.challenged_id)) : Promise.resolve(null),
      ]);
      let challengerVotes = 0, opponentVotes = 0;
      try {
        const { rows: vrows } = await query<{ side: string; cnt: number }>(
          `SELECT side, COUNT(*) as cnt FROM community_votes WHERE challenge_id = ? GROUP BY side`, [id]);
        for (const vr of vrows) {
          if (vr.side === 'challenger') challengerVotes = Number(vr.cnt);
          else if (vr.side === 'opponent') opponentVotes = Number(vr.cnt);
        }
      } catch { /* votes not critical */ }
      return rowToChallenge(r, ch, op, challengerVotes, opponentVotes);
    } catch { /* fallback */ }
  }
  const fs = loadFile();
  const c = fs.challenges.find(x => x.id === id);
  if (!c) return null;
  const [ch, op] = await Promise.all([buildParticipant(c.challengerId), buildParticipant(c.challengedId)]);
  return { ...c, challengerVotes: c.challengerVotes || 0, opponentVotes: c.opponentVotes || 0, challenger: ch, challenged: op };
}

export async function createChallenge(input: CreateChallengeInput): Promise<Challenge> {
  await ensureMigrated();
  const { matchId, matchSnapshot: ms, challengerId, challengedId = null, stakeKes = 0, isPublic = true, isFake = false } = input;
  // Normalise picks — accept array or legacy single string
  const picks = input.challengerPicks?.length
    ? input.challengerPicks
    : input.challengerPick
      ? [{ pick: input.challengerPick, odds: 2.00, group: 'Match Result' }]
      : [];
  const challengerPickJson = JSON.stringify(picks);
  const escrow: EscrowStatus = stakeKes > 0 ? 'challenger_locked' : 'none';
  const kickoffVal = ms.kickoff ? new Date(ms.kickoff).toISOString().slice(0, 19).replace('T', ' ') : null;

  if (hasDb()) {
    try {
      const res = await query<Record<string, unknown>>(
        `INSERT INTO challenges
          (match_id, match_home_team, match_away_team, match_home_logo, match_away_logo,
           match_league, match_sport, match_kickoff, match_status,
           challenger_id, challenged_id, challenger_pick,
           stake_kes, platform_fee_pct, status, escrow_status,
           is_fake, is_public, watchers)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,10,'pending',?,?,?,0)`,
        [matchId, ms.homeTeam, ms.awayTeam, ms.homeLogo || null, ms.awayLogo || null,
          ms.league, ms.sport, kickoffVal, ms.status || 'scheduled',
          challengerId, challengedId, challengerPickJson, stakeKes, escrow, isFake ? 1 : 0, isPublic ? 1 : 0]
      );
      const insertId = (res as unknown as { insertId?: number }).insertId || (res.rows as unknown as { insertId?: number }[])?.[0]?.insertId;
      if (insertId) {
        const created = await getChallengeById(Number(insertId));
        if (created) return created;
      }
    } catch (e) { console.error('[createChallenge DB]', e); }
  }

  // File fallback
  const fs = loadFile();
  const now = new Date().toISOString();
  const id = fs.nextId++;
  const c: Challenge = {
    id, matchId,
    matchHomeTeam: ms.homeTeam, matchAwayTeam: ms.awayTeam,
    matchHomeLogo: ms.homeLogo || null, matchAwayLogo: ms.awayLogo || null,
    matchLeague: ms.league, matchSport: ms.sport,
    matchKickoff: ms.kickoff || null, matchStatus: ms.status || 'scheduled',
    challengerId, challengedId, challengerPick: challengerPickJson, challengedPick: null,
    challengerPicks: picks, challengedPicks: [],
    stakeKes, platformFeePct: 10, status: 'pending', escrowStatus: escrow,
    isFake, winnerId: null, drawRefunded: false, isPublic, watchers: 0,
    challengerVotes: 0, opponentVotes: 0,
    challenger: null, challenged: null, createdAt: now, updatedAt: now,
  };
  fs.challenges.unshift(c);
  persistFile();
  const [ch, op] = await Promise.all([buildParticipant(challengerId), buildParticipant(challengedId)]);
  return { ...c, challenger: ch, challenged: op };
}

export async function acceptChallenge(
  id: number,
  userId: number,
  picks: import('./challenge-picks').PickSelection[] | string,
): Promise<{ ok: boolean; error?: string }> {
  await ensureMigrated();
  // Normalise picks input — can be array or legacy string
  const picksArr: import('./challenge-picks').PickSelection[] = Array.isArray(picks)
    ? picks
    : [{ pick: String(picks), odds: 2.00, group: 'Match Result' }];
  const picksJson = JSON.stringify(picksArr);

  const ch = await getChallengeById(id);
  if (!ch) return { ok: false, error: 'Challenge not found' };
  if (ch.status !== 'pending') return { ok: false, error: 'Challenge is no longer open' };
  // A match that already kicked off cannot take new predictions.
  const acceptKickoff = toUtcMs(ch.matchKickoff);
  if (acceptKickoff > 0 && Date.now() - acceptKickoff > 15 * 60 * 1000) {
    return { ok: false, error: 'This match has already started. Choose a match that has not kicked off.' };
  }
  if (ch.challengerId === userId) return { ok: false, error: 'You cannot accept your own challenge' };
  if (ch.challengedId && ch.challengedId !== userId) return { ok: false, error: 'This challenge is reserved for another user' };

  // Lock wallet for real users
  if (ch.stakeKes > 0 && !isFakeUserId(userId)) {
    const bal = getBalance(userId);
    if (bal < ch.stakeKes) {
      return { ok: false, error: `Insufficient balance. Need KES ${ch.stakeKes.toLocaleString()}, have KES ${bal.toLocaleString()}`, };
    }
    const res = debit(userId, ch.stakeKes, {
      type: 'competition_entry',
      description: `Challenge stake: ${ch.matchHomeTeam} vs ${ch.matchAwayTeam}`,
      meta: { challengeId: id },
    });
    if (!res.ok) return { ok: false, error: res.error };
  }

  const newEscrow: EscrowStatus = ch.stakeKes > 0 ? 'both_locked' : 'none';
  if (hasDb()) {
    try {
      await query(
        `UPDATE challenges SET challenged_id=?, challenged_pick=?, status='active', escrow_status=?, updated_at=NOW() WHERE id=?`,
        [userId, picksJson, newEscrow, id]
      );
      return { ok: true };
    } catch (e) { console.error('[acceptChallenge DB]', e); }
  }
  const fs = loadFile();
  const idx = fs.challenges.findIndex(x => x.id === id);
  if (idx >= 0) {
    fs.challenges[idx] = { ...fs.challenges[idx], challengedId: userId, challengedPick: picksJson, challengedPicks: picksArr, status: 'active', escrowStatus: newEscrow, updatedAt: new Date().toISOString() };
    persistFile();
  }
  return { ok: true };
}

export async function cancelChallenge(id: number, requesterId: number): Promise<boolean> {
  await ensureMigrated();
  const ch = await getChallengeById(id);
  if (!ch) return false;
  if (ch.challengerId !== requesterId) return false;
  if (!['pending', 'active'].includes(ch.status)) return false;

  // Refund challenger stake
  if (ch.stakeKes > 0 && !isFakeUserId(ch.challengerId)) {
    credit(ch.challengerId, ch.stakeKes, { type: 'refund', description: `Cancelled challenge: ${ch.matchHomeTeam} vs ${ch.matchAwayTeam}`, meta: { challengeId: id } });
  }
  // Refund opponent if they had accepted
  if (ch.challengedId && ch.escrowStatus === 'both_locked' && ch.stakeKes > 0 && !isFakeUserId(ch.challengedId)) {
    credit(ch.challengedId, ch.stakeKes, { type: 'refund', description: `Cancelled challenge: ${ch.matchHomeTeam} vs ${ch.matchAwayTeam}`, meta: { challengeId: id } });
  }

  if (hasDb()) {
    try {
      await query(`UPDATE challenges SET status='cancelled', escrow_status='refunded', updated_at=NOW() WHERE id=?`, [id]);
      return true;
    } catch { /* fallback */ }
  }
  const fs = loadFile();
  const idx = fs.challenges.findIndex(x => x.id === id);
  if (idx >= 0) { fs.challenges[idx] = { ...fs.challenges[idx], status: 'cancelled', escrowStatus: 'refunded', updatedAt: new Date().toISOString() }; persistFile(); }
  return true;
}

export async function settleChallenge(id: number, homeScore: number, awayScore: number): Promise<{ ok: boolean; winnerId?: number | null; draw?: boolean; error?: string }> {
  await ensureMigrated();
  const ch = await getChallengeById(id);
  if (!ch) return { ok: false, error: 'Not found' };
  if (ch.status === 'settled') return { ok: false, error: 'Already settled' };
  if (!ch.challengedId || !ch.challengedPick) return { ok: false, error: 'Challenge not yet accepted by opponent' };

  // ─── Points-based winner determination ─────────────────────────────────────
  // Each correct pick earns its odds as points. Highest total points wins.
  // Tiebreaker: points deficit (maxPossible - earned). Lower deficit wins.
  // Only a true draw (both had equal max and equal earned) triggers a refund.
  const chPicks = ch.challengerPicks.length ? ch.challengerPicks : parsePicks(ch.challengerPick);
  const opPicks = ch.challengedPicks.length ? ch.challengedPicks : parsePicks(ch.challengedPick);
  const challengerPoints = calcPoints(chPicks, homeScore, awayScore);
  const challengedPoints = calcPoints(opPicks, homeScore, awayScore);

  let winnerId: number | null = null;
  let drawRefunded = false;

  if (challengerPoints > challengedPoints) {
    winnerId = ch.challengerId;
  } else if (challengedPoints > challengerPoints) {
    winnerId = ch.challengedId;
  } else {
    // Equal earned points — tiebreak by who lost the least potential points
    const cMax = maxPoints(chPicks);
    const oMax = maxPoints(opPicks);
    const cDeficit = cMax - challengerPoints; // how much challenger "left on the table"
    const oDeficit = oMax - challengedPoints;
    if (cDeficit < oDeficit) {
      winnerId = ch.challengerId; // challenger lost fewer points
    } else if (oDeficit < cDeficit) {
      winnerId = ch.challengedId; // challenged lost fewer points
    } else {
      drawRefunded = true; // genuinely tied in both earned and max — true draw
    }
  }

  const pot = ch.stakeKes * 2;
  const fee = Math.round(pot * (ch.platformFeePct / 100));
  const payout = pot - fee;

  // Move real money only for real (non-fake) challenges
  if (!ch.isFake) {
    if (drawRefunded) {
      if (!isFakeUserId(ch.challengerId)) credit(ch.challengerId, ch.stakeKes, { type: 'refund', description: `Draw refund: ${ch.matchHomeTeam} vs ${ch.matchAwayTeam}`, meta: { challengeId: id, finalScore: `${homeScore}-${awayScore}` } });
      if (ch.challengedId && !isFakeUserId(ch.challengedId)) credit(ch.challengedId, ch.stakeKes, { type: 'refund', description: `Draw refund: ${ch.matchHomeTeam} vs ${ch.matchAwayTeam}`, meta: { challengeId: id } });
    } else if (winnerId !== null) {
      if (!isFakeUserId(winnerId)) credit(winnerId, payout, { type: 'prize_payout', description: `Challenge win: ${ch.matchHomeTeam} vs ${ch.matchAwayTeam} (${ch.challengerPick} vs ${ch.challengedPick})`, meta: { challengeId: id, fee, pot, finalScore: `${homeScore}-${awayScore}` } });
      if (fee > 0) credit(PLATFORM_WALLET_ID, fee, { type: 'adjustment', description: `Platform fee: challenge #${id}`, meta: { challengeId: id } });
    }
  }

  if (hasDb()) {
    try {
      await query(
        `UPDATE challenges SET status='settled', winner_id=?, draw_refunded=?, escrow_status='settled', match_status='finished', updated_at=NOW() WHERE id=?`,
        [winnerId, drawRefunded ? 1 : 0, id]
      );
    } catch (e) { console.error('[settleChallenge DB]', e); }
  }
  const fs = loadFile();
  const idx = fs.challenges.findIndex(x => x.id === id);
  if (idx >= 0) {
    fs.challenges[idx] = { ...fs.challenges[idx], status: 'settled', winnerId, drawRefunded, escrowStatus: 'settled', matchStatus: 'finished', updatedAt: new Date().toISOString() };
    persistFile();
  }

  // Push notification to challenge watchers (topic broadcast)
  try {
    const { sendPushToTopic } = await import('./push-sender');
    const matchLabel = `${ch.matchHomeTeam} vs ${ch.matchAwayTeam}`;
    const cMax = maxPoints(chPicks);
    const oMax = maxPoints(opPicks);
    const cDeficit = cMax - challengerPoints;
    const oDeficit = oMax - challengedPoints;
    const tiedByDeficit = !drawRefunded && winnerId !== null && challengerPoints === challengedPoints;
    const resultLabel = drawRefunded
      ? `Draw — both tied on points and max potential · stakes refunded`
      : winnerId === ch.challengerId
        ? tiedByDeficit
          ? `${ch.challenger?.displayName || 'Challenger'} wins by tiebreaker! (both ${challengerPoints.toFixed(2)} pts · ${cDeficit.toFixed(2)} vs ${oDeficit.toFixed(2)} pts lost)`
          : `${ch.challenger?.displayName || 'Challenger'} wins! (${challengerPoints.toFixed(2)} vs ${challengedPoints.toFixed(2)} pts)`
        : tiedByDeficit
          ? `${ch.challenged?.displayName || 'Opponent'} wins by tiebreaker! (both ${challengedPoints.toFixed(2)} pts · ${oDeficit.toFixed(2)} vs ${cDeficit.toFixed(2)} pts lost)`
          : `${ch.challenged?.displayName || 'Opponent'} wins! (${challengedPoints.toFixed(2)} vs ${challengerPoints.toFixed(2)} pts)`;
    await sendPushToTopic(`challenge_${id}`, {
      title: `⚔️ Challenge Settled: ${matchLabel}`,
      body: resultLabel,
      url: '/challenges',
    });
  } catch { /* non-critical */ }

  // Direct push + in-app notification to each participant (personalised win/loss/draw)
  try {
    const { notifyParticipantsSettled } = await import('./challenge-notify');
    await notifyParticipantsSettled({
      challengeId: id,
      challengerId: ch.challengerId,
      challengedId: ch.challengedId,
      winnerId,
      draw: drawRefunded,
      homeTeam: ch.matchHomeTeam,
      awayTeam: ch.matchAwayTeam,
      score: `${homeScore}-${awayScore}`,
      challengerName: ch.challenger?.displayName || 'Challenger',
      challengedName: ch.challenged?.displayName || 'Opponent',
    });
  } catch { /* non-critical */ }

  return { ok: true, winnerId, draw: drawRefunded };
}

// ─── Watchers ─────────────────────────────────────────────────────────────────

export async function incrementWatchers(id: number): Promise<void> {
  await ensureMigrated();
  if (hasDb()) {
    try {
      await query(`UPDATE challenges SET watchers = watchers + 1 WHERE id = ?`, [id]);
      return;
    } catch { /* fallback */ }
  }
  const fs = loadFile();
  const idx = fs.challenges.findIndex(x => x.id === id);
  if (idx >= 0) { fs.challenges[idx] = { ...fs.challenges[idx], watchers: (fs.challenges[idx].watchers || 0) + 1 }; persistFile(); }
}

// ─── Community votes ──────────────────────────────────────────────────────────

async function ensureVotesTable(): Promise<void> {
  if (!hasDb()) return;
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS community_votes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        challenge_id INT NOT NULL,
        user_id INT NOT NULL,
        side VARCHAR(20) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_vote (challenge_id, user_id),
        INDEX idx_cv_challenge (challenge_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `, []);
  } catch { /* exists */ }
}

export async function getCommunityVotes(challengeId: number, userId?: number): Promise<{
  challengerVotes: number; opponentVotes: number; userVote: string | null;
}> {
  await ensureVotesTable();
  if (hasDb()) {
    try {
      const { rows: counts } = await query<{ side: string; cnt: number }>(
        `SELECT side, COUNT(*) as cnt FROM community_votes WHERE challenge_id = ? GROUP BY side`,
        [challengeId]
      );
      let challengerVotes = 0; let opponentVotes = 0;
      for (const r of counts) {
        if (r.side === 'challenger') challengerVotes = Number(r.cnt);
        else if (r.side === 'opponent') opponentVotes = Number(r.cnt);
      }
      let userVote: string | null = null;
      if (userId) {
        const { rows: uv } = await query<{ side: string }>(
          `SELECT side FROM community_votes WHERE challenge_id = ? AND user_id = ?`,
          [challengeId, userId]
        );
        if (uv.length) userVote = uv[0].side;
      }
      return { challengerVotes, opponentVotes, userVote };
    } catch { /* fallback */ }
  }
  return { challengerVotes: 0, opponentVotes: 0, userVote: null };
}

export async function voteCommunity(challengeId: number, userId: number, side: 'challenger' | 'opponent'): Promise<{
  ok: boolean; challengerVotes: number; opponentVotes: number; userVote: string;
}> {
  await ensureVotesTable();
  if (hasDb()) {
    try {
      await query(
        `INSERT INTO community_votes (challenge_id, user_id, side) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE side = VALUES(side)`,
        [challengeId, userId, side]
      );
    } catch { /* ignore */ }
  }
  const result = await getCommunityVotes(challengeId, userId);
  return { ok: true, ...result, userVote: result.userVote || side };
}

// ─── Auto-settle cron ─────────────────────────────────────────────────────────

async function fetchMatchResult(matchId: string): Promise<{ status: string; homeScore: number | null; awayScore: number | null } | null> {
  try {
    const { getMatchById } = await import('./api/unified-sports-api');
    const m = await getMatchById(matchId);
    if (!m) return null;
    return { status: m.status || '', homeScore: m.homeScore ?? null, awayScore: m.awayScore ?? null };
  } catch { return null; }
}

const FINISHED_STATUSES = new Set([
  'finished', 'final', 'ft', 'full-time', 'fulltime', 'complete', 'completed',
  'ended', 'after extra time', 'after penalties', 'walkover', 'awarded',
  'aet', 'pen',
]);

function isStatusFinished(status: string): boolean {
  const s = (status || '').toLowerCase().trim();
  if (FINISHED_STATUSES.has(s)) return true;
  // Match cron's substring behaviour so providers' verbose status strings
  // (e.g. "Match Finished", "Full Time") are still recognised as finished.
  for (const fs of FINISHED_STATUSES) { if (s.includes(fs)) return true; }
  return false;
}

// ─── Stale challenge cleanup ─────────────────────────────────────────────────

// No match can still be live this long after kickoff. Battles older than this
// that never received a result are closed instead of showing as live forever.
const MATCH_STALE_MS = 6 * 60 * 60 * 1000;
const NO_KICKOFF_STALE_MS = 24 * 60 * 60 * 1000;

function toUtcMs(value: string | null | undefined): number {
  if (!value) return 0;
  const s = String(value).trim();
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? s.replace(' ', 'T') + 'Z' : s;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export function isChallengeStale(c: Challenge, now = Date.now()): boolean {
  if (c.status !== 'active' && c.status !== 'pending') return false;
  const kickoff = toUtcMs(c.matchKickoff);
  if (kickoff > 0) return now - kickoff > MATCH_STALE_MS;
  const created = toUtcMs(c.createdAt);
  return created > 0 && now - created > NO_KICKOFF_STALE_MS;
}

/**
 * Close a stale challenge and refund locked stakes.
 * The row is claimed with a conditional update first, so two cron runs that
 * see the same stale challenge cannot refund it twice.
 */
interface StaleRefundInfo {
  id: number;
  escrowStatus: string;
  challengerId: number;
  challengedId: number | null;
  stakeKes: number;
  isFake: boolean;
  homeTeam: string;
  awayTeam: string;
}

// Money moves only after the row is claimed, so two cron runs cannot refund twice.
// Fake battles move no money.
function refundStaleStakes(c: StaleRefundInfo, reason: string): void {
  if (c.isFake || c.stakeKes <= 0) return;
  const locked = c.escrowStatus === 'challenger_locked' || c.escrowStatus === 'both_locked';
  if (locked && !isFakeUserId(c.challengerId)) {
    credit(c.challengerId, c.stakeKes, {
      type: 'refund',
      description: `Challenge cancelled, no result: ${c.homeTeam} vs ${c.awayTeam}`,
      meta: { challengeId: c.id, reason },
    });
  }
  if (c.escrowStatus === 'both_locked' && c.challengedId && !isFakeUserId(c.challengedId)) {
    credit(c.challengedId, c.stakeKes, {
      type: 'refund',
      description: `Challenge cancelled, no result: ${c.homeTeam} vs ${c.awayTeam}`,
      meta: { challengeId: c.id, reason },
    });
  }
}

function refundInfoOf(c: Challenge): StaleRefundInfo {
  return {
    id: c.id,
    escrowStatus: c.escrowStatus,
    challengerId: c.challengerId,
    challengedId: c.challengedId,
    stakeKes: c.stakeKes,
    isFake: c.isFake,
    homeTeam: c.matchHomeTeam,
    awayTeam: c.matchAwayTeam,
  };
}

async function closeStaleChallenge(c: Challenge, reason: string): Promise<boolean> {
  if (hasDb()) {
    try {
      const res = await execute(
        `UPDATE challenges
         SET status='cancelled', escrow_status='refunded', match_status='finished', updated_at=NOW()
         WHERE id=? AND status IN ('pending','active')`,
        [c.id],
      );
      if (res.affectedRows === 0) return false;
    } catch (e) {
      console.error('[closeStaleChallenge DB]', e);
      return false;
    }
  } else {
    const fs = loadFile();
    const idx = fs.challenges.findIndex(x => x.id === c.id);
    if (idx < 0 || !['pending', 'active'].includes(fs.challenges[idx].status)) return false;
    fs.challenges[idx] = {
      ...fs.challenges[idx],
      status: 'cancelled',
      escrowStatus: 'refunded',
      matchStatus: 'finished',
      updatedAt: new Date().toISOString(),
    };
    persistFile();
  }

  refundStaleStakes(refundInfoOf(c), reason);
  return true;
}

/**
 * Close every stale row in the DB, not only the 100 newest rows returned by
 * getChallenges(). Safe to run on each settlement pass.
 */
async function sweepStaleChallengesInDb(reason: string): Promise<number> {
  if (!hasDb()) return 0;
  try {
    const { rows } = await query<{
      id: number; escrow_status: string; challenger_id: number; challenged_id: number | null;
      stake_kes: number; is_fake: number; match_home_team: string; match_away_team: string;
    }>(
      `SELECT id, escrow_status, challenger_id, challenged_id, stake_kes, is_fake,
              match_home_team, match_away_team
       FROM challenges
       WHERE status IN ('pending','active')
         AND (
           (match_kickoff IS NOT NULL AND match_kickoff < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 6 HOUR))
           OR (match_kickoff IS NULL AND created_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 24 HOUR))
         )
       LIMIT 200`,
      [],
    );

    let closed = 0;
    for (const r of rows) {
      const info: StaleRefundInfo = {
        id: Number(r.id),
        escrowStatus: String(r.escrow_status || 'none'),
        challengerId: Number(r.challenger_id),
        challengedId: r.challenged_id ? Number(r.challenged_id) : null,
        stakeKes: Number(r.stake_kes || 0),
        isFake: Boolean(Number(r.is_fake)),
        homeTeam: String(r.match_home_team || ''),
        awayTeam: String(r.match_away_team || ''),
      };
      try {
        const res = await execute(
          `UPDATE challenges
           SET status='cancelled', escrow_status='refunded', match_status='finished', updated_at=NOW()
           WHERE id=? AND status IN ('pending','active')`,
          [info.id],
        );
        if (res.affectedRows === 0) continue;
        refundStaleStakes(info, reason);
        closed++;
      } catch { /* try the next row */ }
    }
    return closed;
  } catch (e) {
    console.error('[sweepStaleChallenges]', e);
    return 0;
  }
}

export async function settlePendingChallenges(): Promise<{ settled: number; cancelled: number; skipped: number; errors: number }> {
  await ensureMigrated();

  // Process active challenges (both players picked) — determine winner
  const active = await getChallenges('active');
  // Process pending challenges (no opponent yet) — auto-cancel if match finished
  const pending = await getChallenges('pending');

  let settled = 0; let cancelled = 0; let skipped = 0; let errors = 0;

  // Close all stale rows first, including rows beyond the 100-row fetch limit.
  cancelled += await sweepStaleChallengesInDb('match started more than 6 hours ago');

  // ── Settle active challenges whose matches are finished ───────────────────
  for (const c of active) {
    if (!c.challengedPick || !c.matchId) { skipped++; continue; }
    // No result after 6 hours? Close it so it stops showing as live.
    if (isChallengeStale(c)) {
      const closed = await closeStaleChallenge(c, 'match result unavailable after 6 hours');
      if (closed) cancelled++; else skipped++;
      continue;
    }
    try {
      const match = await fetchMatchResult(c.matchId);
      // The status-sync cron already writes a normalised match_status to the
      // DB every 5 minutes — trust it too, not just a fresh API refetch,
      // since providers sometimes go quiet/stale right after full time.
      const dbSaysFinished = isStatusFinished(c.matchStatus);
      if (!match) {
        if (dbSaysFinished) { skipped++; continue; } // no scores to settle with yet
        skipped++; continue;
      }
      if (!isStatusFinished(match.status) && !dbSaysFinished) { skipped++; continue; }
      if (match.homeScore === null || match.awayScore === null) { skipped++; continue; }
      const res = await settleChallenge(c.id, match.homeScore, match.awayScore);
      if (res.ok) settled++;
      else errors++;
    } catch { errors++; }
  }

  // ── Auto-cancel pending challenges whose matches already finished ─────────
  // No opponent accepted — refund challenger stake and close the challenge.
  for (const c of pending) {
    if (!c.matchId) { skipped++; continue; }
    if (isChallengeStale(c)) {
      const closed = await closeStaleChallenge(c, 'match started more than 6 hours ago with no opponent');
      if (closed) cancelled++; else skipped++;
      continue;
    }
    try {
      const match = await fetchMatchResult(c.matchId);
      const dbSaysFinished = isStatusFinished(c.matchStatus);
      if (!match && !dbSaysFinished) { skipped++; continue; }
      if (match && !isStatusFinished(match.status) && !dbSaysFinished) { skipped++; continue; }

      // Refund challenger stake if they had locked funds
      if (c.stakeKes > 0 && !isFakeUserId(c.challengerId)) {
        credit(c.challengerId, c.stakeKes, {
          type: 'refund',
          description: `Auto-cancelled challenge (match finished, no opponent): ${c.matchHomeTeam} vs ${c.matchAwayTeam}`,
          meta: { challengeId: c.id },
        });
      }

      // Mark cancelled in DB / file
      if (hasDb()) {
        try {
          await query(
            `UPDATE challenges SET status='cancelled', escrow_status='refunded', match_status='finished', updated_at=NOW() WHERE id=?`,
            [c.id]
          );
        } catch { /* fallback to file */ }
      }
      const fs = loadFile();
      const idx = fs.challenges.findIndex(x => x.id === c.id);
      if (idx >= 0) {
        fs.challenges[idx] = {
          ...fs.challenges[idx],
          status: 'cancelled', escrowStatus: 'refunded', matchStatus: 'finished',
          updatedAt: new Date().toISOString(),
        };
        persistFile();
      }
      cancelled++;
    } catch { errors++; }
  }

  return { settled, cancelled, skipped, errors };
}

// ─── Fake challenge seeding from real matches ─────────────────────────────────

export async function seedFakeChallengesFromMatches(matches: MatchSnapshot[]): Promise<number> {
  await ensureMigrated();

  // Only seed if fewer than 4 ACTIVE/PENDING fake challenges exist.
  // Settled fake challenges don't count — this allows re-seeding fresh matches.
  let existingFake = 0;
  if (hasDb()) {
    try {
      const { rows } = await query<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM challenges WHERE is_fake = 1 AND status IN ('pending', 'active')`,
        []
      );
      existingFake = Number(rows[0]?.cnt || 0);
    } catch { /* ignore */ }
  } else {
    const fs = loadFile();
    existingFake = fs.challenges.filter(c => c.isFake && (c.status === 'pending' || c.status === 'active')).length;
  }
  if (existingFake >= 8) return 0;
  const room = 8 - existingFake;

  const fakes = getFakeTipsters();
  if (fakes.length < 8) return 0;

  // Only seed challenges for matches that haven't started yet (or just kicked off).
  // Live/in-progress matches are fine if kickoff was <15 min ago so picks still make sense.
  // Matches that are well underway or past kickoff >15 min are excluded — bettors can't
  // sensibly make pre-match picks for a match already in progress.
  // Do not open a second bot challenge on a match that already has one open.
  // The same fixture can arrive under two IDs from two sources, so team names
  // are checked as well.
  // Club prefixes differ between sources ("DSC Arminia Bielefeld" vs
  // "Arminia Bielefeld"), so compare the meaningful name tokens only.
  const TEAM_STOP = new Set([
    'fc', 'sc', 'ac', 'afc', 'cf', 'dsc', 'club', 'the', 'cd', 'ud', 'sv',
    'vfl', 'vfb', 'tsg', 'fk', 'sk', 'bk', 'if', 'ik', 'as', 'us', 'de',
  ]);
  const nameTokens = (name: string) =>
    name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(t => t.length > 2 && !TEAM_STOP.has(t) && !/^\d+$/.test(t))
      .sort()
      .join(' ');
  const teamKey = (home: string, away: string) =>
    `${nameTokens(home)}|${nameTokens(away)}`;
  const busyMatches = new Set<string>();
  const busyTeams = new Set<string>();
  if (hasDb()) {
    try {
      const { rows } = await query<{ match_id: string; match_home_team: string; match_away_team: string }>(
        `SELECT match_id, match_home_team, match_away_team FROM challenges WHERE status IN ('pending','active')`,
        []
      );
      for (const row of rows) {
        if (row.match_id) busyMatches.add(String(row.match_id));
        busyTeams.add(teamKey(String(row.match_home_team || ''), String(row.match_away_team || '')));
      }
    } catch { /* ignore */ }
  } else {
    for (const c of loadFile().challenges) {
      if (c.status !== 'pending' && c.status !== 'active') continue;
      if (c.matchId) busyMatches.add(c.matchId);
      busyTeams.add(teamKey(c.matchHomeTeam || '', c.matchAwayTeam || ''));
    }
  }

  const nowMs = Date.now();
  const upcoming = matches.filter(m => {
    if (busyMatches.has(m.id)) return false;
    if (busyTeams.has(teamKey(m.homeTeam, m.awayTeam))) return false;
    const s = (m.status || '').toLowerCase();
    const koMs = m.kickoff ? new Date(m.kickoff).getTime() : 0;
    const elapsedMin = koMs > 0 ? (nowMs - koMs) / 60_000 : -1;
    const isScheduled = s === 'scheduled' || s === 'upcoming' || s === '' || !m.status;
    // Allow "just kicked off" (< 15 min elapsed) for live matches
    const isJustStarted = (s === 'live' || s === '1h' || s === 'inprogress') && elapsedMin >= 0 && elapsedMin < 15;
    // Exclude if kickoff was >15 min ago (match well underway) or match is finished/settled
    const isFinished = s === 'finished' || s === 'ft' || s === 'full-time' || s === 'completed' ||
      s === '2h' || s === 'ht' || s === 'halftime' || s === 'aet' || s === 'pen';
    if (isFinished) return false;
    if (koMs > 0 && elapsedMin > 15) return false; // past >15 min → skip
    return isScheduled || isJustStarted;
  }).slice(0, 6);
  if (upcoming.length === 0) return 0;

  const stakes = [500, 1000, 1500, 2000];
  let seeded = 0;

  // Multi-pick combos for fake challenges — each side picks 2-3 markets
  // Resolve real odds from match snapshot — use actual bookmaker odds when available
  function realOdds(pick: string, mOdds: { home: number; draw: number; away: number } | null | undefined): number {
    if (mOdds) {
      const p = pick.toLowerCase();
      if (p === 'home win' && mOdds.home > 1) return Math.round(mOdds.home * 100) / 100;
      if (p === 'draw' && mOdds.draw > 1) return Math.round(mOdds.draw * 100) / 100;
      if (p === 'away win' && mOdds.away > 1) return Math.round(mOdds.away * 100) / 100;
      // Derived: double chance uses implied probability
      if ((p === '1x' || p === 'x2') && mOdds.home > 1 && mOdds.draw > 1 && mOdds.away > 1) {
        const pH = 1 / mOdds.home, pD = 1 / mOdds.draw, pA = 1 / mOdds.away;
        const margin = pH + pD + pA;
        const dc = p === '1x' ? (pH + pD) / margin : (pD + pA) / margin;
        return Math.max(1.01, Math.round((1 / dc) * 100) / 100);
      }
    }
    // Default fallback odds per market
    const FALLBACK: Record<string, number> = {
      'home win': 2.20, 'draw': 3.20, 'away win': 2.80,
      'over 2.5': 1.85, 'under 2.5': 1.95, 'over 1.5': 1.35, 'under 1.5': 2.75,
      'btts yes': 1.75, 'btts no': 2.05, '1x': 1.40, 'x2': 1.45, '12': 1.40,
    };
    return FALLBACK[pick.toLowerCase()] || 2.00;
  }

  const PICK_TEMPLATES: Array<Array<{ value: string; group: string }>> = [
    [{ value: 'Home Win', group: 'Match Result' }, { value: 'Over 2.5', group: 'Goals' }],
    [{ value: 'Away Win', group: 'Match Result' }, { value: 'BTTS Yes', group: 'Both Teams Score' }],
    [{ value: 'Draw', group: 'Match Result' }, { value: 'Under 2.5', group: 'Goals' }],
    [{ value: 'Home Win', group: 'Match Result' }, { value: 'BTTS Yes', group: 'Both Teams Score' }],
    [{ value: 'Away Win', group: 'Match Result' }, { value: 'Over 1.5', group: 'Goals' }],
    [{ value: '1X', group: 'Double Chance' }, { value: 'Over 2.5', group: 'Goals' }],
    [{ value: 'Home Win', group: 'Match Result' }, { value: 'Over 1.5', group: 'Goals' }, { value: 'BTTS Yes', group: 'Both Teams Score' }],
    [{ value: 'Away Win', group: 'Match Result' }, { value: 'BTTS No', group: 'Both Teams Score' }],
  ];

  const usedTeams = new Set<string>();
  let seededIndex = 0;
  for (const m of upcoming) {
    if (seeded >= Math.min(room, 5)) break;
    const key = teamKey(m.homeTeam, m.awayTeam);
    if (usedTeams.has(key)) continue;
    usedTeams.add(key);
    const i = seededIndex++;
    const ft1 = fakes[(i * 2) % fakes.length];
    const ft2 = fakes[(i * 2 + 1) % fakes.length];
    const mOdds = m.odds || null;
    const combo1 = PICK_TEMPLATES[i % PICK_TEMPLATES.length].map(p => ({ pick: p.value, odds: realOdds(p.value, mOdds), group: p.group }));
    const combo2 = PICK_TEMPLATES[(i + 3) % PICK_TEMPLATES.length].map(p => ({ pick: p.value, odds: realOdds(p.value, mOdds), group: p.group }));
    const stakeKes = stakes[i % stakes.length];

    try {
      const challenge = await createChallenge({
        matchId: m.id,
        matchSnapshot: m,
        challengerId: ft1.id,
        challengerPicks: combo1,
        challengedId: ft2.id,
        stakeKes,
        isFake: true,
        isPublic: true,
      });

      // Immediately accept with opponent's multi-picks
      const combo2Json = JSON.stringify(combo2);
      if (hasDb()) {
        try {
          await query(
            `UPDATE challenges SET challenged_pick=?, status='active', escrow_status='both_locked', updated_at=NOW() WHERE id=?`,
            [combo2Json, challenge.id]
          );
        } catch { /* ignore */ }
      } else {
        const fs = loadFile();
        const idx = fs.challenges.findIndex(x => x.id === challenge.id);
        if (idx >= 0) { fs.challenges[idx] = { ...fs.challenges[idx], challengedPick: combo2Json, challengedPicks: combo2, status: 'active', escrowStatus: 'both_locked' }; persistFile(); }
      }
      seeded++;
    } catch (e) { console.error('[seedFake]', e); }
  }
  return seeded;
}

// Legacy export kept for any remaining imports
export function seedFakeChallengesIfEmpty(): void { /* no-op — replaced by seedFakeChallengesFromMatches */ }
