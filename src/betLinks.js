import { useEffect, useState } from 'react';
import { apiClient, getApiUrl } from './config';
import { isRecord } from './decoding';

const HOSTS = { kalshi: 'kalshi.com', novig: 'novig.onelink.me' };

const slipUrl = (value, source) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === HOSTS[source] ? url.href : null;
  } catch {
    return null;
  }
};

// Each link to a Kalshi or Novig bet slip (crf04/statsplus#613), both sides or
// neither; a link that fails any check is dropped. None for an answer about
// another game or player, or without a future expiry.
export const decodeBetLinks = (payload, gameId, playerId) => {
  const expiresAt = Date.parse(payload?.expires_at);
  if (
    !isRecord(payload) ||
    payload.game_id !== gameId ||
    payload.player_id !== playerId ||
    !Array.isArray(payload.links) ||
    !(expiresAt > Date.now())
  )
    return { links: [], expiresAt: null };
  const links = payload.links.flatMap((link) => {
    if (!isRecord(link) || !Object.hasOwn(HOSTS, link.source)) return [];
    const over = slipUrl(link.over, link.source);
    const under = slipUrl(link.under, link.source);
    return typeof link.market === 'string' && Number.isFinite(link.line) && over && under
      ? [{ market: link.market, source: link.source, line: link.line, over, under }]
      : [];
  });
  return { links, expiresAt };
};

// Any status is an answer, so a refusal never reaches the client's error handling.
const fetchBetLinks = async (gameId, playerId, signal) => {
  const response = await apiClient.get(getApiUrl('BET_LINKS'), {
    params: { game_id: gameId, player_id: playerId },
    signal,
    validateStatus: () => true,
  });
  return response.status === 200 ? decodeBetLinks(response.data, gameId, playerId) : null;
};

/**
 * While `enabled`, reads the player's bet-slip links for one game and returns
 * `linkFor(market, source, line)`: `{ over, under }` URLs, or undefined. Links
 * drop at their expiry; a failed read is no links.
 */
export const useBetLinks = (gameId, playerId, enabled) => {
  const key = enabled && gameId && playerId ? `${gameId}|${playerId}` : null;
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    let expiry;
    fetchBetLinks(gameId, playerId, controller.signal)
      .then((answer) => {
        if (controller.signal.aborted || !answer?.links.length) return;
        setState({ key, links: answer.links });
        expiry = setTimeout(() => setState(null), answer.expiresAt - Date.now());
      })
      .catch(() => {});
    return () => {
      controller.abort();
      clearTimeout(expiry);
      setState(null);
    };
  }, [key, gameId, playerId]);
  const links = state?.key === key ? state.links : [];
  return (market, source, line) =>
    links.find((link) => link.market === market && link.source === source && link.line === line);
};
