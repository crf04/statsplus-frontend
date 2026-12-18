import {
  NBA_TEAM_TRICODES,
  TARGET_BASES,
  TARGET_SLICES,
  AVERAGE_BASE,
  POSITION_BASE,
  POSITION_GROUPS,
  QUALIFIER_LIMIT,
  formatQualifier,
  deriveTargetTitle,
  nudgeThresholdPercent,
  parseAverageThreshold,
  parseThresholdPercent,
  shareToThresholdPercent,
  findTargetBase,
  isDietQualifier,
} from './targetCatalog';
import { QUALIFIER_STAT_GROUPS, STAT_GROUPS, averageUnit, statLabel } from './statValues';
import { useDietBaselines } from './useTargets';
import { useLabSeason } from './backtestSample';
import './TargetWorkbench.css';
import './TargetForm.css';
import OpponentContext from './OpponentContext';
import useOpponentContext from './useOpponentContext';
import {
  TargetAddMenu,
  TargetBacktestRows,
  TargetConditionRows,
  normalizeConditions,
  validConditions,
} from './TargetConditions';
import HelpTip from '../help/HelpTip';

/*
 * A new Qualifier starts without a threshold. A pre-filled one would make the
 * form saveable before anybody had composed anything, and the first Target of
 * the day would be whatever the defaults happened to say.
 */
export const blankQualifier = () => ({
  base: 'shot_zones',
  sliceKey: TARGET_SLICES.shot_zones[0][0],
  comparator: 'at_or_above',
  thresholdPercent: '',
});

/*
 * A season-average row's threshold is a plain number typed in the stat's own
 * units, so it carries its text apart from a diet row's percentage.
 */
const blankAverage = () => ({
  base: AVERAGE_BASE,
  stat: STAT_GROUPS['Box score'][0],
  comparator: 'at_or_above',
  thresholdText: '',
});

export const blankTargetDraft = () => ({
  opponent: NBA_TEAM_TRICODES[0],
  positions: [],
  qualifiers: [blankQualifier()],
  note: '',
});

const requestQualifier = (qualifier) =>
  qualifier.unfamiliar
    ? {
        base: qualifier.base,
        sliceKey: qualifier.sliceKey,
        comparator: qualifier.comparator,
        threshold: qualifier.threshold,
      }
    : qualifier.base === AVERAGE_BASE
      ? {
          base: AVERAGE_BASE,
          stat: qualifier.stat,
          comparator: qualifier.comparator,
          threshold: parseAverageThreshold(qualifier.thresholdText),
        }
      : {
          base: qualifier.base,
          sliceKey: qualifier.sliceKey,
          comparator: qualifier.comparator,
          threshold: parseThresholdPercent(qualifier.thresholdPercent),
        };

/*
 * The Position is not a row: it is the toggle above the rows. None selected
 * means any position, and nothing is sent. One selected is sent first, as
 * the title reads it.
 */
export const targetDraftToRequest = (draft) => ({
  opponent: draft.opponent,
  qualifiers: [
    ...(draft.positions?.length
      ? [
          {
            base: POSITION_BASE,
            groups: POSITION_GROUPS.filter((group) => draft.positions.includes(group)),
          },
        ]
      : []),
    ...draft.qualifiers.map(requestQualifier),
  ],
  note: draft.note.trim(),
  ...(draft.conditions !== undefined ? { conditions: normalizeConditions(draft.conditions) } : {}),
});

export const targetToDraft = (target) => ({
  opponent: target.opponent,
  positions: target.qualifiers.find(({ base }) => base === POSITION_BASE)?.groups ?? [],
  qualifiers: target.qualifiers
    .filter(({ base }) => base !== POSITION_BASE)
    .map((qualifier) =>
      qualifier.base === AVERAGE_BASE
        ? {
            base: AVERAGE_BASE,
            stat: qualifier.stat,
            comparator: qualifier.comparator,
            thresholdText: String(qualifier.threshold),
          }
        : Object.hasOwn(TARGET_SLICES, qualifier.base)
          ? {
              base: qualifier.base,
              sliceKey: qualifier.sliceKey,
              comparator: qualifier.comparator,
              thresholdPercent: shareToThresholdPercent(qualifier.threshold),
            }
          : // A base this build has no vocabulary for stays as stored.
            {
              base: qualifier.base,
              sliceKey: qualifier.sliceKey,
              comparator: qualifier.comparator,
              threshold: qualifier.threshold,
              unfamiliar: true,
            },
    ),
  note: target.note,
  ...(target.conditions !== undefined ? { conditions: target.conditions } : {}),
});

/*
 * A draft is saveable only when every Qualifier is complete, because a Target
 * with a half-written criterion would filter for something nobody chose. The
 * two failures are worth different sentences, so the form says which one it is.
 */
export const describeDraft = (draft) => {
  if (draft.qualifiers.length === 0 && !draft.positions?.length) {
    return { valid: false, problem: 'Add at least one Qualifier before saving.' };
  }
  if (!validConditions(draft.conditions)) {
    const playerMinutes = draft.conditions?.playerMinutes;
    if (
      playerMinutes !== null &&
      playerMinutes !== undefined &&
      (!Number.isInteger(playerMinutes) || playerMinutes < 0 || playerMinutes > 48)
    )
      return {
        valid: false,
        problem: 'Player game minutes must be an integer from 0 through 48.',
      };
    return {
      valid: false,
      problem:
        'Choose a defender and a valid minutes threshold; the date window must run from earlier to later.',
    };
  }
  const request = targetDraftToRequest(draft);
  if (request.qualifiers.length > QUALIFIER_LIMIT) {
    return {
      valid: false,
      problem: `A Target holds at most ${QUALIFIER_LIMIT} Qualifiers, counting its Position.`,
    };
  }
  const unset = request.qualifiers.find((qualifier) => qualifier.threshold === null);
  if (unset) {
    return {
      valid: false,
      problem:
        unset.base === AVERAGE_BASE
          ? 'Every season average threshold must be a number from 0 to 1000.'
          : 'Every threshold must be a share between 0% and 100%.',
    };
  }
  return { valid: true, problem: null, request };
};

export default function TargetForm({
  draft,
  onChange,
  onSubmit,
  onCancel,
  submitLabel = 'Save Target',
  busy = false,
  lockOpponent = false,
  showActions = true,
  cancelLabel = 'Cancel',
  title,
}) {
  const { valid, problem, request } = describeDraft(draft);
  const baselines = useDietBaselines();
  // League averages and opponent readings are the published season's, so they
  // stand beside another season's evidence only by mixing seasons.
  const otherSeason = useLabSeason()?.otherSeason ?? false;
  const opponentContext = useOpponentContext(draft.opponent, draft.qualifiers);
  const patchQualifier = (index, patch) =>
    onChange({
      qualifiers: draft.qualifiers.map((qualifier, position) =>
        position === index ? { ...qualifier, ...patch } : qualifier,
      ),
    });

  const replaceQualifier = (index, next) =>
    onChange({
      qualifiers: draft.qualifiers.map((qualifier, position) =>
        position === index ? next : qualifier,
      ),
    });
  const positions = draft.positions ?? [];
  // The limit counts every kind, so a first Position group is one more.
  const rowLimitReached = draft.qualifiers.length + (positions.length ? 1 : 0) >= QUALIFIER_LIMIT;

  const noteField = (
    <label className="target-note">
      <span className="target-label">Why</span>
      <input
        aria-label="Why · optional"
        value={draft.note}
        placeholder="optional"
        maxLength={280}
        onChange={(event) => onChange({ note: event.target.value })}
      />
    </label>
  );

  return (
    <form
      className="target-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && !busy) onSubmit(request);
      }}
    >
      <fieldset disabled={busy} className="target-form-fields">
        <div className="target-form-card">
          <div className="target-form-row">
            {lockOpponent ? (
              <p className="target-form-opponent" aria-label="Opponent">
                <span className="target-label visually-hidden">Opponent</span>
                <b>{draft.opponent}</b>
              </p>
            ) : (
              <label className="target-form-opponent">
                <span className="target-label visually-hidden">Opponent</span>
                <select
                  aria-label="Opponent"
                  value={draft.opponent}
                  onChange={(event) =>
                    onChange({
                      opponent: event.target.value,
                      ...(draft.conditions?.defender
                        ? {
                            conditions: {
                              ...draft.conditions,
                              defender: { ...draft.conditions.defender, playerId: null },
                            },
                          }
                        : {}),
                    })
                  }
                >
                  {NBA_TEAM_TRICODES.map((tricode) => (
                    <option key={tricode} value={tricode}>
                      {tricode}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {noteField}
            {/* Stored titles remain authoritative until the criteria move. */}
            <div className="target-form-preview visually-hidden">
              {!title && (
                <span className="target-label">Title preview · derived from the Qualifiers</span>
              )}
              {valid ? (
                <h1 className="target-title">{title || deriveTargetTitle(request)}</h1>
              ) : (
                <p>Complete the Qualifiers to see the title.</p>
              )}
            </div>
          </div>

          <div className="target-position" role="group" aria-label="Position">
            <span className="target-label">Position</span>
            {POSITION_GROUPS.map((group) => (
              <button
                key={group}
                type="button"
                aria-pressed={positions.includes(group)}
                disabled={rowLimitReached && positions.length === 0}
                onClick={() =>
                  onChange({
                    positions: positions.includes(group)
                      ? positions.filter((chosen) => chosen !== group)
                      : [...positions, group],
                  })
                }
              >
                {group}
              </button>
            ))}
            <small>{positions.length ? '' : 'Any position'}</small>
          </div>

          {draft.qualifiers.map((qualifier, index) =>
            qualifier.unfamiliar ? (
              <div className="target-qualifier is-unfamiliar" key={index}>
                <span
                  className="target-unfamiliar"
                  aria-label={`Qualifier ${index + 1}, read-only`}
                >
                  {formatQualifier(qualifier)}
                  <small> · kept as stored; this page cannot edit it</small>
                </span>
                <button
                  type="button"
                  className="target-remove"
                  aria-label={`Remove Qualifier ${index + 1}`}
                  onClick={() =>
                    onChange({
                      qualifiers: draft.qualifiers.filter((_, position) => position !== index),
                    })
                  }
                >
                  ×
                </button>
              </div>
            ) : (
              <div className="target-qualifier" key={index}>
                <select
                  aria-label={`Qualifier ${index + 1} diet base`}
                  value={qualifier.base}
                  onChange={(event) =>
                    event.target.value === AVERAGE_BASE
                      ? replaceQualifier(index, {
                          ...blankAverage(),
                          comparator: qualifier.comparator,
                        })
                      : replaceQualifier(index, {
                          ...(isDietQualifier(qualifier)
                            ? qualifier
                            : { ...blankQualifier(), comparator: qualifier.comparator }),
                          base: event.target.value,
                          sliceKey: TARGET_SLICES[event.target.value][0][0],
                        })
                  }
                >
                  {TARGET_BASES.map((base) => (
                    <option key={base.key} value={base.key}>
                      {base.label}
                    </option>
                  ))}
                  <option value={AVERAGE_BASE}>Season average</option>
                </select>
                {qualifier.base === AVERAGE_BASE ? (
                  <>
                    <select
                      aria-label={`Qualifier ${index + 1} stat`}
                      value={qualifier.stat}
                      onChange={(event) => patchQualifier(index, { stat: event.target.value })}
                    >
                      {Object.entries(QUALIFIER_STAT_GROUPS).map(([group, keys]) => (
                        <optgroup key={group} label={group}>
                          {keys.map((key) => (
                            <option key={key} value={key}>
                              {statLabel(key)}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <AverageThreshold
                      qualifier={qualifier}
                      index={index}
                      onChange={(patch) => patchQualifier(index, patch)}
                    />
                  </>
                ) : (
                  <>
                    {/* A stored Target can name a slice this page has no label for. A
                  picker would silently swap it for its first option, so an unknown
                  slice is shown as it was stored and left alone. */}
                    {TARGET_SLICES[qualifier.base].some(([key]) => key === qualifier.sliceKey) ? (
                      <select
                        aria-label={`Qualifier ${index + 1} slice`}
                        value={qualifier.sliceKey}
                        onChange={(event) =>
                          patchQualifier(index, { sliceKey: event.target.value })
                        }
                      >
                        {TARGET_SLICES[qualifier.base].map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        aria-label={`Qualifier ${index + 1} slice`}
                        className="target-unknown-slice"
                        value={qualifier.sliceKey}
                        disabled
                      >
                        <option value={qualifier.sliceKey}>{qualifier.sliceKey}</option>
                      </select>
                    )}
                    <QualifierSlider
                      qualifier={qualifier}
                      index={index}
                      leagueShare={
                        otherSeason
                          ? undefined
                          : baselines.shares[qualifier.base]?.[qualifier.sliceKey]
                      }
                      onChange={(patch) => patchQualifier(index, patch)}
                    />
                    {!otherSeason && (
                      <OpponentContext
                        opponent={draft.opponent}
                        qualifier={qualifier}
                        {...opponentContext.forQualifier(qualifier)}
                        onRetry={opponentContext.retry}
                      />
                    )}
                  </>
                )}
                <button
                  type="button"
                  className="target-remove"
                  aria-label={`Remove Qualifier ${index + 1}`}
                  onClick={() =>
                    onChange({
                      qualifiers: draft.qualifiers.filter((_, position) => position !== index),
                    })
                  }
                >
                  ×
                </button>
              </div>
            ),
          )}
          {otherSeason && (
            <small className="target-baselines-unavailable">
              League averages and opponent context cover the published season, so they are hidden
              while the Lab reads another.
            </small>
          )}
          {!otherSeason && baselines.status === 'error' && (
            <small className="target-baselines-unavailable">League averages unavailable.</small>
          )}
          <TargetConditionRows
            opponent={draft.opponent}
            conditions={draft.conditions}
            onChange={(conditions) => onChange({ conditions })}
          />
          <TargetAddMenu
            conditions={draft.conditions}
            onChange={(conditions) => onChange({ conditions })}
            qualifierLimitReached={rowLimitReached}
            onQualifier={() => onChange({ qualifiers: [...draft.qualifiers, blankQualifier()] })}
          />
        </div>

        <section className="target-form-card" aria-label="Backtest">
          <span className="target-label target-section-label">
            Backtest
            <HelpTip tip="targetLab" />
          </span>
          <TargetBacktestRows
            conditions={draft.conditions}
            onChange={(conditions) => onChange({ conditions })}
          />
        </section>

        {!valid && <p className="target-form-problem">{problem}</p>}
        {showActions && (
          <div className="target-form-actions">
            <button type="submit" className="target-primary" disabled={!valid || busy}>
              {submitLabel}
            </button>
            {onCancel && (
              <button type="button" className="target-ghost" onClick={onCancel} disabled={busy}>
                {cancelLabel}
              </button>
            )}
          </div>
        )}
      </fieldset>
    </form>
  );
}

function QualifierSlider({ qualifier, index, leagueShare, onChange }) {
  const value = Number(qualifier.thresholdPercent) || 0;
  const league = typeof leagueShare === 'number' ? leagueShare * 100 : null;
  const ceiling = Math.max(60, (Math.floor(Math.max(value, league || 0) / 10) + 1) * 10);
  const above = qualifier.comparator === 'at_or_above';
  return (
    <div className={`target-slider-row ${above ? 'is-at-or-above' : 'is-at-or-below'}`}>
      <button
        type="button"
        className="target-comparator-toggle"
        aria-label={
          above ? 'At or above; switch to at or below' : 'At or below; switch to at or above'
        }
        onClick={() => onChange({ comparator: above ? 'at_or_below' : 'at_or_above' })}
      >
        {above ? '≥' : '≤'}
      </button>
      <div
        className="target-slider-track"
        style={{ '--threshold-position': `${(value / ceiling) * 100}%` }}
      >
        <output className="target-slider-value">
          {qualifier.thresholdPercent === '' ? 'Choose' : `${value}%`}
        </output>
        <input
          type="range"
          min="0"
          max={ceiling}
          step="0.1"
          aria-label={`Qualifier ${index + 1} threshold percent`}
          aria-valuetext={qualifier.thresholdPercent === '' ? 'Choose a threshold' : `${value}%`}
          value={value}
          onChange={(event) =>
            onChange({
              thresholdPercent: String(
                Math.min(100, Number(Number(event.target.value).toFixed(1))),
              ),
            })
          }
          onKeyDown={(event) => {
            const delta = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
            if (!delta) return;
            event.preventDefault();
            onChange({
              thresholdPercent: nudgeThresholdPercent(qualifier.thresholdPercent, delta),
            });
          }}
        />
        {league !== null && (
          <span className="target-league-tick" style={{ left: `${(league / ceiling) * 100}%` }}>
            league {Math.round(league * 10) / 10}%
          </span>
        )}
      </div>
      <small className="target-slider-unit">{findTargetBase(qualifier.base)?.unit}</small>
    </div>
  );
}

/*
 * An Average Qualifier is a bound on a plain number, in the stat's own units,
 * so it is typed rather than slid: a percentage track would claim a 0–100
 * range and a unit it does not have.
 */
function AverageThreshold({ qualifier, index, onChange }) {
  const above = qualifier.comparator === 'at_or_above';
  return (
    <div
      className={`target-slider-row target-average-row ${above ? 'is-at-or-above' : 'is-at-or-below'}`}
    >
      <button
        type="button"
        className="target-comparator-toggle"
        aria-label={
          above ? 'At or above; switch to at or below' : 'At or below; switch to at or above'
        }
        onClick={() => onChange({ comparator: above ? 'at_or_below' : 'at_or_above' })}
      >
        {above ? '≥' : '≤'}
      </button>
      <input
        className="target-average-input"
        type="number"
        inputMode="decimal"
        min="0"
        max="1000"
        step="any"
        placeholder="Choose"
        aria-label={`Qualifier ${index + 1} threshold`}
        value={qualifier.thresholdText}
        onChange={(event) => onChange({ thresholdText: event.target.value })}
      />
      <small className="target-slider-unit">{averageUnit(qualifier.stat)} average</small>
    </div>
  );
}
