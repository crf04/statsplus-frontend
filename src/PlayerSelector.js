import { useState, useEffect } from 'react';
import { Row, Col, Form, FormControl, ListGroup } from 'react-bootstrap';
import { LINE_TYPE_GROUPS } from './filterUtils';
import './PlayerSelector.css';
import { formatNumber } from './numberUtils';
import { lineSourceId, lineSourcesFor, marketFor } from './gameLogsApi';
import { useBetLinks } from './betLinks';
import { bookName } from './matchups/displayConfig';
import { formatPrice, staleLabel } from './matchups/linePrices';
import { shortSlateDay } from './home/homeFormat';

const hasPrice = (source) => source.over !== null || source.under !== null;

// "DraftKings 26.5, Over −110, Under −115"; a provider with no per-pick price
// is named with its line alone, and a stale book ends with its age.
const sourceLabel = (source) =>
  [
    `${bookName(source.key)} ${formatNumber(source.line, 1)}`,
    ...(hasPrice(source)
      ? [
          source.over === null ? 'no Over price' : `Over ${formatPrice(source.over)}`,
          source.under === null ? 'no Under price' : `Under ${formatPrice(source.under)}`,
        ]
      : []),
    ...(source.stale ? [staleLabel(source.updatedAt)] : []),
  ].join(', ');

// The sources grouped by the line they post, lowest line first; each group
// keeps the order the backend sends.
const byLine = (sources) => {
  const groups = new Map();
  sources.forEach((source) =>
    groups.set(source.line, [...(groups.get(source.line) ?? []), source]),
  );
  return [...groups].sort(([a], [b]) => a - b);
};

// The best price on one side of a line: the highest American odds among the
// sources with a current price there, with every source tied at it. A stale
// quote is listed in the table but never counted as the best. Null when no
// current source prices that side.
const bestPrice = (sources, side) => {
  const priced = sources.filter((source) => source[side] !== null && !source.stale);
  if (priced.length === 0) return null;
  const price = Math.max(...priced.map((source) => source[side]));
  return { price, sources: priced.filter((source) => source[side] === price) };
};

const SIDE_NAME = { over: 'Over', under: 'Under' };

// One best price: tapping it picks the chosen source when that source is one
// of the tied best, else the first of them.
function BestPrice({ line, side, best, lineSource, onChoose }) {
  if (!best) return <span className="line-best line-best-none">—</span>;
  const chosen = best.sources.find((source) => lineSourceId(source) === lineSource);
  const names = best.sources.map((source) => bookName(source.key));
  return (
    <button
      type="button"
      className="line-best"
      aria-pressed={Boolean(chosen)}
      aria-label={`Best ${SIDE_NAME[side]} ${formatNumber(line, 1)} ${formatPrice(best.price)}, ${names.join(', ')}`}
      onClick={() => onChoose(chosen ?? best.sources[0])}
    >
      <span className="line-best-side">{side === 'over' ? 'O' : 'U'}</span>
      <span className="line-best-price">{formatPrice(best.price)}</span>
      <span className="line-best-books">{names.join(' · ')}</span>
    </button>
  );
}

// Every source posting one line, a row each: tapping anywhere on the row picks
// it, and its name is the button a keyboard reaches.
function OddsTable({ id, line, sources, best, lineSource, onChoose, slipFor }) {
  const cell = (source, side) => {
    if (source[side] === null) return <td>—</td>;
    const top = best[side]?.sources.includes(source);
    const slip = source.kind === 'provider' && slipFor(source.key, source.line)?.[side];
    return (
      <td className={top ? 'line-odds-best' : undefined}>
        {formatPrice(source[side])}
        {slip && (
          <a
            className="line-odds-slip"
            href={slip}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${SIDE_NAME[side]} ${formatNumber(source.line, 1)} at ${bookName(source.key)}`}
            onClick={(event) => event.stopPropagation()}
          >
            ↗
          </a>
        )}
      </td>
    );
  };
  return (
    <table id={id} className="line-odds" aria-label={`Odds at ${formatNumber(line, 1)}`}>
      <thead>
        <tr>
          <th scope="col">Book</th>
          <th scope="col">Over</th>
          <th scope="col">Under</th>
        </tr>
      </thead>
      <tbody>
        {sources.map((source) => {
          const id = lineSourceId(source);
          return (
            // The button's own click bubbles here, so the row is the one handler.
            <tr key={id} className="line-odds-row" onClick={() => onChoose(source)}>
              <th scope="row">
                <button
                  type="button"
                  className="line-source"
                  aria-pressed={lineSource === id}
                  aria-label={sourceLabel(source)}
                >
                  {bookName(source.key)}
                  {source.stale && (
                    <span className="line-source-stale">{staleLabel(source.updatedAt)}</span>
                  )}
                </button>
              </th>
              {cell(source, 'over')}
              {cell(source, 'under')}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function LineSourcePicker({ posted, sources, lineSource, onChoose, openLines, onToggle, slipFor }) {
  const game = [posted.matchup, posted.gameDate && shortSlateDay(posted.gameDate)]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="line-sources" role="group" aria-labelledby="line-sources-label">
      <div className="line-sources-head">
        <span id="line-sources-label" className="player-selector-label">
          Posted Lines:
        </span>
        {game && <span className="line-sources-game">{game}</span>}
      </div>
      <div className="line-sources-list">
        {byLine(sources).map(([line, group]) => {
          const best = { over: bestPrice(group, 'over'), under: bestPrice(group, 'under') };
          const open = openLines.includes(line);
          const tableId = `line-odds-${String(line).replace('.', '-')}`;
          const sideProps = { line, lineSource, onChoose };
          return (
            <div key={line} className="line-sources-group">
              <span
                className="line-sources-value"
                data-chosen={group.some((source) => lineSource === lineSourceId(source))}
              >
                {formatNumber(line, 1)}
              </span>
              <BestPrice side="over" best={best.over} {...sideProps} />
              <BestPrice side="under" best={best.under} {...sideProps} />
              <button
                type="button"
                className="line-sources-toggle"
                aria-expanded={open}
                aria-controls={open ? tableId : undefined}
                aria-label={`Odds at ${formatNumber(line, 1)}, ${group.length} ${group.length === 1 ? 'book' : 'books'}`}
                onClick={() => onToggle(line)}
              >
                {group.length} {group.length === 1 ? 'book' : 'books'} {open ? '▴' : '▾'}
              </button>
              {open && (
                <OddsTable
                  id={tableId}
                  line={line}
                  sources={group}
                  best={best}
                  lineSource={lineSource}
                  onChoose={onChoose}
                  slipFor={slipFor}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const PlayerSelector = ({
  selectedPlayer,
  setSelectedPlayer,
  lineType,
  setLineType,
  lineValue,
  onTypeLineValue,
  lineSource,
  onChooseSource,
  playerList,
  postedLine,
  playerSearchDisabled = false,
  playerId = null,
  linksAllowed = false,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(0);
  // The lines whose odds tables are open, for this player and Line Type: kept
  // here, outside the picker, so a refetch that briefly clears the posted
  // lines does not close them, and dropped when the player or Line Type changes.
  const openKey = `${selectedPlayer}|${lineType}`;
  const [opened, setOpened] = useState({ key: openKey, lines: [] });
  if (opened.key !== openKey) setOpened({ key: openKey, lines: [] });
  const openLines = opened.key === openKey ? opened.lines : [];
  const toggleLine = (line) =>
    setOpened({
      key: openKey,
      lines: openLines.includes(line)
        ? openLines.filter((open) => open !== line)
        : [...openLines, line],
    });

  // Update search term when selectedPlayer changes (from natural language query)
  useEffect(() => {
    setSearchTerm(selectedPlayer);
  }, [selectedPlayer]);

  const sources = lineSourcesFor(postedLine, lineType);
  const linkFor = useBetLinks(
    postedLine?.gameId,
    playerId,
    linksAllowed && openLines.length > 0 && sources.length > 0,
  );

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearchTerm(value);

    if (value.length > 0) {
      const filteredPlayers = playerList
        .filter((player) => player.toLowerCase().includes(value.toLowerCase()))
        .slice(0, 3); // Limit to 3 suggestions
      setSuggestions(filteredPlayers);
      setActiveSuggestionIndex(0);
    } else {
      setSuggestions([]);
      setActiveSuggestionIndex(0);
    }
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Escape') {
      setSuggestions([]);
      setActiveSuggestionIndex(0);
      return;
    }

    if (suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestionIndex((index) => (index + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestionIndex((index) => (index - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleSuggestionClick(suggestions[activeSuggestionIndex] || suggestions[0]);
    }
  };

  const handleSuggestionClick = (player) => {
    setSelectedPlayer(player);
    setSearchTerm(player);
    setSuggestions([]);
    setActiveSuggestionIndex(0);
  };

  const handleLineValueChange = (e) => {
    const value = e.target.value;
    if (value === '' || (!isNaN(parseFloat(value)) && isFinite(value))) {
      onTypeLineValue(value);
    }
  };

  return (
    <Row className="player-selector-row">
      <Col className="position-relative">
        <Form.Group>
          <Form.Label htmlFor="player-selector-input" className="player-selector-label">
            Player:
          </Form.Label>
          <FormControl
            id="player-selector-input"
            type="text"
            value={searchTerm}
            onChange={handleSearchChange}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search for a player"
            disabled={playerSearchDisabled}
            className="player-selector-input"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={suggestions.length > 0}
            aria-controls="player-selector-suggestions"
            aria-activedescendant={
              suggestions.length > 0 ? `player-suggestion-${activeSuggestionIndex}` : undefined
            }
          />
          {suggestions.length > 0 && (
            <ListGroup id="player-selector-suggestions" className="suggestions-list" role="listbox">
              {suggestions.map((player, index) => (
                <ListGroup.Item
                  key={player}
                  id={`player-suggestion-${index}`}
                  as="button"
                  type="button"
                  action
                  role="option"
                  aria-selected={index === activeSuggestionIndex}
                  onClick={() => handleSuggestionClick(player)}
                >
                  {player}
                </ListGroup.Item>
              ))}
            </ListGroup>
          )}
        </Form.Group>
      </Col>
      <Col xs="auto" className="player-selector-narrow">
        <Form.Group>
          <Form.Label htmlFor="player-selector-line-type" className="player-selector-label">
            Line Type:
          </Form.Label>
          <Form.Select
            id="player-selector-line-type"
            value={lineType}
            onChange={(e) => setLineType(e.target.value)}
            className="player-selector-select"
          >
            <option value="None">None</option>
            {LINE_TYPE_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </optgroup>
            ))}
          </Form.Select>
        </Form.Group>
      </Col>
      <Col xs="auto" className="player-selector-narrow">
        <Form.Group>
          <Form.Label htmlFor="player-selector-line-value" className="player-selector-label">
            Line Value:
          </Form.Label>
          <FormControl
            id="player-selector-line-value"
            type="text"
            inputMode="decimal"
            value={lineValue}
            onChange={handleLineValueChange}
            placeholder="Enter value"
            className="player-selector-input"
          />
        </Form.Group>
      </Col>
      {sources.length > 0 && (
        <Col xs={12}>
          <LineSourcePicker
            posted={postedLine}
            sources={sources}
            lineSource={lineSource}
            onChoose={(source) => onChooseSource(lineSourceId(source))}
            openLines={openLines}
            onToggle={toggleLine}
            slipFor={(source, line) => linkFor(marketFor(lineType), source, line)}
          />
        </Col>
      )}
    </Row>
  );
};

export default PlayerSelector;
