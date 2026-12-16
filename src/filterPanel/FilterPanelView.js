import { playByPlayFilterLabels } from '../playByPlay';
// The Filter Set sentence and inline editors, from the frozen J design.
import { useState } from 'react';
import { opponentFilterRankLabel } from '../opponentFilters';
import { TEAM_CODES } from '../targets/opponentContextApi';
import {
  TeamFilterBuilder,
  Range,
  Segmented,
  StatRange,
  StatSelect,
  TeammateSearch,
  selfChipLabel,
} from './parts';

export const formatDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

// Grouped by what each filter narrows; `sub` is the hint shown beside it.
const TILES = [
  { key: 'games', group: 'Games', title: 'Last N games', sub: 'most recent only' },
  { key: 'date', group: 'Games', title: 'Since a date', sub: 'from a start date' },
  { key: 'location', group: 'Games', title: 'Home / Away', sub: 'venue' },
  { key: 'opponent', group: 'Opponent', title: 'One team', sub: 'e.g. vs BOS' },
  { key: 'defense', group: 'Opponent', title: 'Defense rank', sub: 'e.g. top-10 vs PTS' },
  // Hidden from Add a filter for now; a linked playtype rule still edits here.
  { key: 'playtype', group: 'Opponent', title: 'Playtype', sub: 'matchup rating', hidden: true },
  { key: 'teammate', group: 'Player', title: 'Teammate on/off', sub: 'with or without' },
  { key: 'minutes', group: 'Player', title: 'Minutes played', sub: 'his minutes' },
  { key: 'self', group: 'Player', title: 'Own stat line', sub: 'e.g. PTS 20+' },
];
const ADD_GROUPS = ['Games', 'Opponent', 'Player'];

const Rule = ({ kind, children, onEdit, onRemove, name }) => (
  <li className="fpb-rule">
    <button type="button" className="fpb-rule-body" onClick={onEdit}>
      <span className="fpb-rule-kind">{kind}</span>
      <span className="fpb-rule-text">{children}</span>
    </button>
    <button
      type="button"
      className="fp-chip-x"
      aria-label={`Remove ${kind}${name ? ` ${name}` : ''}`}
      onClick={onRemove}
    >
      ×
    </button>
  </li>
);

export const Editor = ({ which, panel, onDone, statColumns }) => {
  const title = TILES.find((tile) => tile.key === which)?.title;
  let body = null;
  if (which === 'teammate') body = <TeammateSearch panel={panel} />;
  if (which === 'games')
    body = (
      <div className="fpb-quick">
        {[5, 10, 15, 20].map((n) => (
          <button
            key={n}
            type="button"
            className={Number(panel.gameFilter) === n ? 'is-on' : ''}
            onClick={() => panel.changeGames(n)}
          >
            {n}
          </button>
        ))}
        <input
          className="fp-input"
          type="number"
          min="0"
          inputMode="numeric"
          placeholder="Custom"
          aria-label="Last N games"
          value={Number(panel.gameFilter) > 0 ? panel.gameFilter : ''}
          onChange={(e) =>
            panel.changeGames(e.target.value === '' ? 0 : parseInt(e.target.value, 10))
          }
        />
      </div>
    );
  if (which === 'date')
    body = (
      <>
        <input
          className="fp-input"
          type="date"
          aria-label="Since date"
          max={panel.dateTo || undefined}
          value={panel.dateFilter}
          onChange={(e) => panel.changeDate(e.target.value)}
        />
        <input
          className="fp-input"
          type="date"
          aria-label="Until date"
          min={panel.dateFilter || undefined}
          value={panel.dateTo}
          onChange={(e) => panel.changeDateTo(e.target.value)}
        />
      </>
    );
  if (which === 'location')
    body = (
      <Segmented
        name="Location"
        value={panel.locationFilter}
        onChange={panel.changeLocation}
        options={['Both', 'Home', 'Away']}
      />
    );
  if (which === 'opponent')
    body = (
      <>
        {panel.nextOpponentTricode && (
          <button
            type="button"
            className="fp-btn-ghost fp-btn-block"
            onClick={() => panel.changeOpponent(panel.nextOpponentTricode)}
          >
            Next: vs {panel.nextOpponentTricode}
          </button>
        )}
        <div className="fpb-quick fpb-teams" role="group" aria-label="Teams">
          {Object.entries(TEAM_CODES).map(([name, tricode]) => (
            <button
              key={tricode}
              type="button"
              title={name}
              aria-pressed={panel.opponentTricode === tricode}
              className={panel.opponentTricode === tricode ? 'is-on' : ''}
              onClick={() => panel.changeOpponent(tricode)}
            >
              {tricode}
            </button>
          ))}
        </div>
      </>
    );
  if (which === 'minutes')
    body = (
      <>
        <div className="fp-rowlabel">
          <span>Minutes played</span>
          <span className="fp-val is-set">
            {panel.minutesFilter[0]}–{panel.minutesFilter[1]}
          </span>
        </div>
        <Range
          value={panel.minutesFilter}
          min={0}
          max={48}
          onChange={panel.changeMinutes}
          labels={['Minimum minutes', 'Maximum minutes']}
        />
      </>
    );
  if (which === 'playtype')
    body = (
      <>
        <div className="fp-rowlabel">
          <span>Playtype matchup rating</span>
          <span className="fp-val is-set">
            {panel.playstyleMatchupRating[0]}–{panel.playstyleMatchupRating[1]}
          </span>
        </div>
        <Range
          value={panel.playstyleMatchupRating}
          min={0}
          max={200}
          onChange={panel.changePlaytype}
          labels={['Minimum rating', 'Maximum rating']}
        />
      </>
    );
  if (which === 'defense') body = <TeamFilterBuilder panel={panel} onAdded={onDone} />;
  if (which === 'self')
    body = (
      <>
        <StatSelect panel={panel} columns={statColumns} />
        <StatRange panel={panel} />
        <button
          type="button"
          className="fp-btn-ghost fp-btn-block"
          disabled={!panel.canAddSelfFilter}
          onClick={() => panel.addSelfFilter() && onDone()}
        >
          Add stat filter
        </button>
      </>
    );
  return (
    <div className="fpb-editor">
      <div className="fpb-editor-head">
        <span>{title}</span>
        <button type="button" className="fp-link" onClick={onDone}>
          Done
        </button>
      </div>
      {body}
    </div>
  );
};

/*
 * `tabs` is the Filters | Saved switch; `body` replaces the filters with the
 * Saved tab; `savedName` names the saved set the filters are; `save` sits
 * beside Apply. All are absent for a reader with no account to save to.
 * `statColumns` narrows the Own stat line choices. `menu` is the Report
 * Builder's compact form (crf04/statsplus#406): the filters as chips beside
 * the Season, a "+ Filter" menu in place of the tiles, and no Apply, because
 * the builder applies each edit itself.
 */
const FilterPanelView = ({
  panel,
  pinned,
  filler,
  tabs,
  body,
  savedName,
  save,
  statColumns,
  menu,
}) => {
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const s = panel.summary;
  const rules = [];
  panel.activePlayers.forEach((player) =>
    rules.push(
      <Rule
        key={`teammate-${player.name}`}
        name={player.name}
        kind={player.status === 'on' ? 'with' : 'without'}
        onEdit={() => panel.togglePlayer(player)}
        onRemove={() => panel.removePlayer(player)}
      >
        {player.name} <em>{player.status === 'on' ? 'on court' : 'off court'}</em>
      </Rule>,
    ),
  );
  if (s.games)
    rules.push(
      <Rule
        key="g"
        kind="last"
        onEdit={() => setEditing('games')}
        onRemove={() => panel.changeGames(0)}
      >
        {s.games} games
      </Rule>,
    );
  if (s.date)
    rules.push(
      <Rule
        key="d"
        kind="since"
        onEdit={() => setEditing('date')}
        onRemove={() => panel.changeDate('')}
      >
        {formatDate(s.date)}
      </Rule>,
    );
  if (s.dateTo)
    rules.push(
      <Rule
        key="dt"
        kind="until"
        onEdit={() => setEditing('date')}
        onRemove={() => panel.changeDateTo('')}
      >
        {formatDate(s.dateTo)}
      </Rule>,
    );
  if (s.location)
    rules.push(
      <Rule
        key="l"
        kind="venue"
        onEdit={() => setEditing('location')}
        onRemove={() => panel.changeLocation('Both')}
      >
        {s.location} games
      </Rule>,
    );
  if (s.minutes)
    rules.push(
      <Rule
        key="m"
        kind="played"
        onEdit={() => setEditing('minutes')}
        onRemove={() => panel.changeMinutes([0, 48])}
      >
        {s.minutes[0]}–{s.minutes[1]} min
      </Rule>,
    );
  if (s.playtype)
    rules.push(
      <Rule
        key="r"
        kind="rating"
        onEdit={() => setEditing('playtype')}
        onRemove={() => panel.changePlaytype([0, 200])}
      >
        playtype {s.playtype[0]}–{s.playtype[1]}
      </Rule>,
    );
  if (s.opponent)
    rules.push(
      <Rule
        key="o"
        name={s.opponent}
        kind="versus"
        onEdit={() => setEditing('opponent')}
        onRemove={panel.clearOpponent}
      >
        {s.opponent}
      </Rule>,
    );
  panel.activeFilters.forEach((filter, index) =>
    rules.push(
      <Rule
        key={`t-${filter.filter}`}
        name={panel.opponentFilterLabel(filter.filter)}
        kind="versus"
        onEdit={() => {
          panel.editDefensiveFilter(filter);
          setEditing('defense');
        }}
        onRemove={() => panel.removeDefensiveFilter(index)}
      >
        {opponentFilterRankLabel(filter.filter, filter.number)}
      </Rule>,
    ),
  );
  panel.activeSelfFilters.forEach((filter, index) =>
    rules.push(
      <Rule
        key={`s-${filter.column}`}
        name={playByPlayFilterLabels[filter.column] ?? filter.column}
        kind="own"
        onEdit={() => {
          panel.editSelfFilter(filter);
          setEditing('self');
        }}
        onRemove={() => panel.removeSelfFilter(index)}
      >
        {selfChipLabel(filter)}
      </Rule>,
    ),
  );

  const startEditing = (key) => {
    if (key === 'self') panel.ensureSeason();
    setEditing(key);
  };
  const editor = editing && (
    <Editor
      which={editing}
      panel={panel}
      statColumns={statColumns}
      onDone={() => setEditing(null)}
    />
  );
  const seasonSelect = panel.seasons && (
    <label className="fpb-season">
      <span>Season</span>
      <select
        className="fp-select"
        value={panel.season}
        onChange={(e) => panel.changeSeason(e.target.value)}
      >
        {panel.seasons.map(({ season, label }) => (
          <option key={season} value={season}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );

  if (menu) {
    return (
      <div className="fp fp-b fp-menu" data-testid="filter-panel">
        <div className="fpm-bar">
          {seasonSelect}
          {rules.length > 0 && (
            <ul className="fpb-rules" aria-label="Filters">
              {rules}
            </ul>
          )}
          <button
            type="button"
            className="fpm-add"
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
          >
            + Filter
          </button>
        </div>
        {adding && (
          <div
            className="fpm-menu"
            role="group"
            aria-label="Add a filter"
            onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
          >
            {TILES.filter((tile) => !tile.hidden).map((tile) => (
              <button
                key={tile.key}
                type="button"
                onClick={() => {
                  setAdding(false);
                  startEditing(tile.key);
                }}
              >
                {tile.title} <span>{tile.sub}</span>
              </button>
            ))}
          </div>
        )}
        {editor}
      </div>
    );
  }

  return (
    <div className={`fp fp-b${pinned ? ' fp-pinned' : ''}`} data-testid="filter-panel">
      <div className="fp-scroll">
        {tabs}
        {body}
        {/* The filters stay mounted under the Saved tab: the panel's context
            reports when the Workspace has settled, and an Apply sent from the
            Saved tab would otherwise wait for it forever. */}
        <div className="fpt-filters" hidden={Boolean(body)}>
          {savedName && <p className="fpt-current">Saved as {savedName}</p>}
          {seasonSelect}
          {rules.length > 0 && <ul className="fpb-rules">{rules}</ul>}

          {editing ? (
            editor
          ) : (
            <>
              <div className="fpb-add" role="group" aria-label="Add a filter">
                <div className="fpb-addlabel" aria-hidden="true">
                  Add a filter
                </div>
                {ADD_GROUPS.map((group) => (
                  <div key={group} className="fpb-addgroup" role="group" aria-label={group}>
                    <div className="fpb-addgroup-title" aria-hidden="true">
                      {group}
                    </div>
                    <ul>
                      {TILES.filter((tile) => tile.group === group && !tile.hidden).map((tile) => (
                        <li key={tile.key}>
                          <button type="button" onClick={() => startEditing(tile.key)}>
                            <b>
                              <span className="fpb-add-plus">+</span> {tile.title}
                            </b>{' '}
                            <span className="fpb-add-hint">{tile.sub}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </>
          )}
          {filler}
        </div>
      </div>

      <div className="fpb-foot">
        {panel.activeCount > 0 && (
          <button type="button" className="fp-link" onClick={panel.resetAll}>
            Clear all
          </button>
        )}
        {save}
        <button type="button" className="fp-btn-primary" onClick={panel.apply}>
          {panel.dirtyCount > 0
            ? `Apply ${panel.dirtyCount} change${panel.dirtyCount === 1 ? '' : 's'}`
            : 'Apply'}
        </button>
      </div>
    </div>
  );
};

export default FilterPanelView;
