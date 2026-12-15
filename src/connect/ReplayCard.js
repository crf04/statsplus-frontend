import { useRef, useState } from 'react';
import ReplayCardFrame from './ReplayCardFrame';
import matchup from './matchupCardSnapshot.json';
import cadeGames from './replays/cade-games.json';
import detroit from './replays/detroit.json';
import jenkins from './replays/jenkins.json';
import rotation from './replays/rotation.json';
import usage from './replays/usage.json';
import ware from './replays/ware.json';
import rim from './replays/rim.json';
import slate from './replays/slate.json';
import wareGames from './replays/ware-games.json';

// Each capture is the connector's own card input. The backtest also needs
// its card-only record to draw the square for each player-game.
const cards = {
  cade: [{ card: 'matchup', data: matchup }, 'Matchup', 'Cade Cunningham against Charlotte'],
  detroit: [detroit, 'Injury report', 'Detroit on April 10'],
  cadeGames: [cadeGames, 'Game logs', 'Cade Cunningham’s points'],
  jenkins: [jenkins, 'Game logs', 'Daniss Jenkins’ assists without Cade'],
  rotation: [rotation, 'Rotation', 'One game · Warriors at Pistons, March 20'],
  usage: [usage, 'On/off', 'Detroit with Cade off the floor'],
  ware: [ware, 'Matchup', "Kel'el Ware against Washington"],
  rim: [rim, 'Backtest', 'Rim scorers against Washington'],
  slate: [slate, 'Slate', 'Points matchups on April 10'],
  wareGames: [wareGames, 'Game logs', "Kel'el Ware’s points"],
};

export default function ReplayCard({ id }) {
  const [capture, kind, subject] = cards[id];
  const title = `CourtAI ${kind} card: ${subject}`;
  const dialog = useRef(null);
  const [expanded, setExpanded] = useState(false);

  return (
    <figure className="demo-card">
      <figcaption>
        <span>
          <strong>{kind}</strong> · {subject}
        </span>
        <button
          type="button"
          className="guide-copy"
          aria-haspopup="dialog"
          onClick={() => {
            setExpanded(true);
            dialog.current.showModal();
          }}
        >
          Expand card <span aria-hidden="true">⤢</span>
        </button>
      </figcaption>
      <div className="demo-card-view">
        <ReplayCardFrame capture={capture} title={title} />
      </div>
      <dialog ref={dialog} aria-label={title} onClose={() => setExpanded(false)}>
        <div className="demo-card-header">
          <strong>{subject}</strong>
          <button className="guide-copy" type="button" onClick={() => dialog.current.close()}>
            Close card
          </button>
        </div>
        {expanded && <ReplayCardFrame capture={capture} title={title} />}
      </dialog>
    </figure>
  );
}
