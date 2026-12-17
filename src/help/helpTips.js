/*
 * What each part of the Matchup and Targets pages means, in one place so the
 * copy can be read and corrected without hunting through the pages.
 */
export const HELP_TIPS = {
  defenseSheet: {
    title: 'Defense Sheet',
    body: [
      'How much this defense allows in each row (play types, shot zones, shot types and more) compared with the league average. Green means it allows more than average, red less.',
      'The track is its rank from 1 to 30, where 30 allows the most.',
    ],
  },
  matchupScore: {
    title: 'Matchup Score',
    body: [
      'Crosses how this player gets the stat with how much this defense allows of it, against the league average. Positive is more of the stat than usual. Each stat tab shows its score for the window.',
      'A single stat lists where his volume comes from: his share of each slice, the opponent’s rank (30th allows the most) and its % vs league. Slices read the season; scores follow the window.',
      'A combo splits its score into each stat and Base. Low confidence marks a score with too few games or too little volume to lean on.',
      'No line marks a market with no line in CourtAI’s books. CourtAI does not carry every book, so the market may still be offered.',
    ],
  },
  targets: {
    title: 'Targets',
    body: [
      'A Target pairs one opponent with Qualifiers, such as OKC vs players above 40% rim share.',
      'When that opponent plays, every player who meets every Qualifier shows as a Fit under Playing tonight.',
    ],
  },
  targetLab: {
    title: 'Backtest',
    body: [
      'Every player who faced this opponent this season and meets every Qualifier, with how they did in those games against their own season averages.',
      'Rules added here, such as a minutes floor, decide which of those games count. It updates as you edit and records past games; it does not predict tonight.',
    ],
  },
  targetGames: {
    title: 'Games',
    body: [
      'Each game in the Backtest, newest first. The mark shows how far the player finished above or below his season average in the stat it is graded on; pick another stat to regrade.',
    ],
  },
};
