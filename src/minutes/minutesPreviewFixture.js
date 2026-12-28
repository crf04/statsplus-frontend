import finishedSlate from '../../e2e/fixtures/minutes-2026-12-10.json';
import tonightSlate from '../../e2e/fixtures/minutes-2026-12-14.json';

// The signed-out preview (crf04/statsplus#639) as the backend cuts it: 2026-12-14
// reduced to MIA @ CHI, each team on its everyone-plays case alone, out of 11
// games, and 2026-12-10 as pushed.
export const previewPayload = () => {
  const cut = (code) => {
    const team = tonightSlate.teams[code];
    return {
      questionable: [],
      happened: null,
      scenarios: [{ if: {}, players: team.scenarios[0].players }],
      ...(team.out && { out: team.out }),
    };
  };
  return JSON.parse(
    JSON.stringify({
      tonight: {
        slate: {
          ...tonightSlate,
          games: tonightSlate.games.filter((game) => game.home === 'CHI'),
          teams: { MIA: cut('MIA'), CHI: cut('CHI') },
          flags: tonightSlate.flags.filter((flag) => ['MIA', 'CHI'].includes(flag.team)),
          swings: [],
          score: null,
        },
        questionable: { MIA: ['Pelle Larsson'], CHI: ['Norman Powell'] },
        games: 11,
      },
      last_finished: finishedSlate,
    }),
  );
};
