import { Card } from 'react-bootstrap';
import PositionTiles, { positionRows } from './PositionTiles';
import { statOfMarket } from './positionDefenseApi';
import usePositionDefense from './usePositionDefense';

/*
 * The game logs page's own section under the Player Profile: the chosen
 * opponent against each Position in the Line Type on screen, the player's own
 * two outlined. Nothing without an opponent, for a stat the read lacks, or
 * with no answer.
 */
export default function OpponentByPosition({ team, lineType, playerId, season }) {
  const tables = usePositionDefense(season);
  const stat = statOfMarket(lineType);
  const rows = positionRows(tables, team, stat, playerId);
  if (!rows.length) return null;
  return (
    <Card className="dark-card mt-4">
      <Card.Body>
        <h4 className="mb-3">{team} by Position</h4>
        <PositionTiles
          rows={rows}
          team={team}
          stat={stat}
          label={`${team} by position`}
          subtitle="vs players’ own averages"
        />
      </Card.Body>
    </Card>
  );
}
