// The page as the home route draws it from useHomeTonight's state, signed out
// unless given an account. Each test file keeps its own jest.mock calls.
import { MemoryRouter } from 'react-router-dom';
import { useHomeTonight } from './useHomeTonight';
import HomeTicker from './HomeTicker';
import HomeTonight from './HomeTonight';

export const Home = ({ account = null }) => {
  const tonight = useHomeTonight(true, account);
  return (
    <MemoryRouter>
      {tonight.ticker && (
        <HomeTicker slateDate={tonight.ticker.slateDate} games={tonight.ticker.games} />
      )}
      {tonight.games && (
        <HomeTonight
          games={tonight.games}
          spotlight={tonight.spotlight}
          targets={tonight.targets}
          slateDate={tonight.slateDate}
          trailing={tonight.trailing}
          onUseQuery={() => {}}
        />
      )}
      <output>{tonight.targets ? `targets:${tonight.targets.total}` : 'no targets'}</output>
    </MemoryRouter>
  );
};
