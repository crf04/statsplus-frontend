/*
 * The line a row shows and the one source whose Over and Under sit beside it.
 * The line is the one Game Logs defaults to: the line most providers post,
 * a tie going to PrizePicks, then alphabetical (crf04/statsplus#274); with no
 * provider posting the stat, the line most sportsbooks quote. The prices are
 * one source's own on that same line, a two-sided market first: a sportsbook,
 * then a prediction market, then a DFS app (whose prices are mostly a flat
 * rule). Null when nobody posts the stat.
 */
const PREDICTION_MARKETS = ['novig', 'kalshi', 'polymarket'];
const byProviderPreference = (a, b) =>
  (b === 'prizepicks') - (a === 'prizepicks') || (a < b ? -1 : a > b ? 1 : 0);

const majority = (sources) => {
  const count = (line) => sources.filter((source) => source.line === line).length;
  return sources.reduce((lead, source) => (count(source.line) > count(lead.line) ? source : lead))
    .line;
};

export const quoteFor = (player, stat) => {
  const providers = Object.keys(player.lines ?? {})
    .sort(byProviderPreference)
    .filter((provider) => Number.isFinite(player.lines[provider]?.[stat]))
    .map((provider) => ({
      source: provider,
      line: player.lines[provider][stat],
      over: player.linePrices?.[provider]?.[stat]?.over ?? null,
      under: player.linePrices?.[provider]?.[stat]?.under ?? null,
    }));
  const books = (player.bookLines?.[stat]?.books ?? [])
    .filter((entry) => Number.isFinite(entry.line) && !entry.stale)
    .map((entry) => ({
      source: entry.book,
      line: entry.line,
      over: entry.over ?? null,
      under: entry.under ?? null,
    }));
  const leading = providers.length ? providers : books;
  if (leading.length === 0) return null;
  const line = majority(leading);
  const onLine = [
    ...books,
    ...providers.filter((source) => PREDICTION_MARKETS.includes(source.source)),
    ...providers.filter((source) => !PREDICTION_MARKETS.includes(source.source)),
  ].filter((source) => source.line === line);
  const priced = onLine.find((source) => source.over !== null && source.under !== null);
  return priced ?? { ...onLine[0], over: null, under: null };
};
