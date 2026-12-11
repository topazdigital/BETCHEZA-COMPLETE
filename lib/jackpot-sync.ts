/**
 * Jackpot sync: pull live cards, keep or replace the stored record, predict new
 * cards and notify subscribers. Used by the hourly cron and the admin refresh
 * button.
 */

import {
  createJackpot,
  deleteJackpot,
  getActiveJackpots,
  getJackpotById,
  updateJackpot,
} from './jackpot-store';
import { pullAllJackpots } from './jackpot-pull';
import { predictJackpotRecord } from './jackpot-predict';

export interface JackpotSyncResult {
  created: number;
  refreshed: number;
  skipped: number;
  predicted: number;
  missing: string[];
  sources: Record<string, string>;
  liveSources: string[];
  message: string;
}

function gamesSignature(games: Array<{ home: string; away: string }>): string {
  return games.map(g => `${g.home}|${g.away}`).join(';').toLowerCase();
}

async function notifySubscribers(newCount: number, bookmakerNames: string[]): Promise<void> {
  if (newCount === 0) return;
  try {
    const { listTopicSubscriptions, sendPushToSubscription } = await import('./push-sender');
    const subs = await listTopicSubscriptions('jackpots');
    if (subs.length === 0) return;
    const title = `🎯 ${newCount} New Jackpot${newCount > 1 ? 's' : ''} Published!`;
    const body = `${bookmakerNames.join(', ')} jackpot${newCount > 1 ? 's are' : ' is'} now open. Get your free AI picks now!`;
    await Promise.allSettled(subs.map(sub =>
      sendPushToSubscription(sub, { title, body, url: '/jackpots', tag: 'new-jackpot', icon: '/icon-192.png' }),
    ));
  } catch (e) {
    console.warn('[jackpot-sync] push notify failed:', e instanceof Error ? e.message : e);
  }
}

export async function syncJackpots(opts?: { predict?: boolean }): Promise<JackpotSyncResult> {
  const { jackpots: pulled, sources, missing, attempted } = await pullAllJackpots();
  const activeByTitle = new Map(getActiveJackpots().map(j => [j.title.toLowerCase(), j]));

  const toPredict: string[] = [];
  const newBookmakers: string[] = [];
  let created = 0;
  let refreshed = 0;
  let skipped = 0;

  for (const def of pulled) {
    const existing = activeByTitle.get(def.title.toLowerCase());
    const now = Date.now();

    if (existing && new Date(existing.deadline).getTime() > now) {
      const newDeadline = new Date(def.deadline).getTime();
      const sameGames = gamesSignature(existing.games) === gamesSignature(def.games);
      const newRound = Number.isFinite(newDeadline) && newDeadline > new Date(existing.deadline).getTime() + 60_000;

      // Same round: keep the record. Fill missing picks but never wipe results.
      if (!newRound) {
        const countMismatch = Math.abs(existing.games.length - def.games.length) > 2;
        const hasResults = existing.games.some(g => g.result);
        if (countMismatch && !hasResults) {
          // The pulled card is a better fixture list than what we stored.
          updateJackpot(existing.id, {
            games: def.games.map((g, i) => ({
              id: `${def.bookmakerSlug}-g${Date.now()}-${i}`,
              home: g.home,
              away: g.away,
              league: g.league,
              kickoffTime: g.kickoffTime,
              prediction: g.prediction,
            })),
            source: def.source,
          });
          toPredict.push(existing.id);
          refreshed++;
          continue;
        }
        skipped++;
        if (!existing.games.some(g => g.aiPrediction) && !hasResults) {
          toPredict.push(existing.id);
        }
        continue;
      }

      // A new round was published under the same title: replace the games.
      updateJackpot(existing.id, {
        games: def.games.map((g, i) => ({
          id: `${def.bookmakerSlug}-g${Date.now()}-${i}`,
          home: g.home,
          away: g.away,
          league: g.league,
          kickoffTime: g.kickoffTime,
          prediction: g.prediction,
        })),
        deadline: def.deadline,
        jackpotAmount: def.jackpotAmount,
        currency: def.currency,
        status: 'active',
      });
      toPredict.push(existing.id);
      refreshed++;
      continue;
    }

    if (existing) deleteJackpot(existing.id);

    const jackpot = createJackpot({
      bookmakerSlug: def.bookmakerSlug,
      bookmakerName: def.bookmakerName,
      title: def.title,
      jackpotAmount: def.jackpotAmount,
      currency: def.currency,
      deadline: def.deadline,
      games: def.games.map((g, i) => ({
        id: `${def.bookmakerSlug}-g${Date.now()}-${i}`,
        home: g.home,
        away: g.away,
        league: g.league,
        kickoffTime: g.kickoffTime,
        prediction: g.prediction,
      })),
      status: 'active',
      source: def.source,
    });

    toPredict.push(jackpot.id);
    newBookmakers.push(def.bookmakerName);
    created++;
  }

  let predicted = 0;
  if (opts?.predict !== false) {
    for (const id of toPredict) {
      const jackpot = getJackpotById(id);
      if (!jackpot) continue;
      const updated = await predictJackpotRecord(jackpot);
      if (updated) predicted++;
    }
  }

  if (created > 0) void notifySubscribers(created, [...new Set(newBookmakers)]);

  const liveSources = Object.keys(sources);
  const message = pulled.length === 0
    ? `No jackpot source returned games. ${missing.length} jackpots unavailable right now.`
    : `${pulled.length} jackpots pulled (${created} new, ${refreshed} refreshed, ${skipped} unchanged). ${predicted} predicted. ${missing.length} unavailable.`;

  console.log(`[jackpot-sync] created=${created} refreshed=${refreshed} skipped=${skipped} predicted=${predicted} missing=${missing.length} attempted=${attempted}`);

  return { created, refreshed, skipped, predicted, missing, sources, liveSources, message };
}
