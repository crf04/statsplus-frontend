// The Matchup page opens on the market last picked, there or from a slate link.
const MARKET_KEY = 'courtai:matchups-market';

export const readStoredMarket = () => {
  try {
    return window.localStorage.getItem(MARKET_KEY);
  } catch {
    return null;
  }
};

export const storeMarket = (market) => {
  try {
    window.localStorage.setItem(MARKET_KEY, market);
  } catch {
    // Private windows refuse storage; the pick still holds for this page.
  }
};
