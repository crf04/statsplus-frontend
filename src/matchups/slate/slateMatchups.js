// Each slate game's matchup, which the slate response does not carry. The
// chosen game loads first and alone; the rest follow in rail order, two at a
// time. Every result lands in one cache per slate keyed by (gameId, season),
// so switching to a game that has loaded is instant.
import { useEffect, useState } from 'react';
import { fetchMatchup } from '../matchupApi';

const CONCURRENCY = 2;

export const matchupKey = (gameId, season) => `${gameId}|${season ?? ''}`;

/*
 * A queue over one slate's games. Nothing starts until `prioritize` names the
 * chosen game, which moves it to the front; while it is in flight nothing else
 * starts. `onSettle(gameId, matchup | 'error')` reports each result once.
 * `abort` cancels every request in flight and drops the rest.
 */
export function createMatchupQueue({ gameIds, load, onSettle, concurrency = CONCURRENCY }) {
  const controller = new AbortController();
  const waiting = [...gameIds];
  const inFlight = new Set();
  let chosen = null;

  const pump = () => {
    while (
      !controller.signal.aborted &&
      waiting.length > 0 &&
      inFlight.size < concurrency &&
      !inFlight.has(chosen)
    ) {
      const gameId = waiting.shift();
      inFlight.add(gameId);
      load(gameId, controller.signal)
        .catch(() => 'error')
        .then((value) => {
          inFlight.delete(gameId);
          if (controller.signal.aborted) return;
          onSettle(gameId, value);
          pump();
        });
    }
  };

  return {
    prioritize(gameId) {
      chosen = gameId;
      const index = waiting.indexOf(gameId);
      if (index > 0) waiting.unshift(...waiting.splice(index, 1));
      pump();
    },
    abort: () => controller.abort(),
  };
}

// gameId → matchup | 'error'; undefined while it loads.
export function useSlateMatchups(gameIds, chosenId, season) {
  const [state, setState] = useState({ queue: null, cache: new Map() });
  const ids = gameIds.join(',');

  useEffect(() => {
    const queue = createMatchupQueue({
      gameIds: ids.split(',').filter(Boolean),
      load: (gameId, signal) => fetchMatchup(gameId, { signal, ...(season ? { season } : {}) }),
      onSettle: (gameId, value) =>
        setState((current) =>
          current.queue === queue
            ? {
                queue,
                cache: new Map(current.cache).set(matchupKey(gameId, season), value),
              }
            : current,
        ),
    });
    setState({ queue, cache: new Map() });
    return () => queue.abort();
  }, [ids, season]);

  const { queue, cache } = state;
  useEffect(() => {
    queue?.prioritize(chosenId);
  }, [queue, chosenId]);

  return (gameId) => cache.get(matchupKey(gameId, season));
}
