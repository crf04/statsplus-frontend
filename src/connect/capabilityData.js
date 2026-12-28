// Everything the connector can do, one real prompt and one real answer each.
// Answers are production connector results captured 2026-10-19 and re-checked
// 2026-10-20 on the completed 2025-26 season; Season stats, Board, Defense
// ranks and Publish report were captured 2026-11-09, Edit Target and Delete
// Target 2026-12-25. `card` marks answers drawn as a card where the chat app
// supports it; `writes` marks the tools that change your account. Detroit on/off
// uses the Dec 15 recording from the demo. Defense by position uses the
// public 2025-26 rebounding table through April 12, 2026.

export const GROUPS = [
  { id: 'night', label: 'Read a night' },
  { id: 'matchup', label: 'Explain a matchup' },
  { id: 'history', label: 'Check the history' },
  { id: 'roles', label: 'Roles and absences' },
  { id: 'ideas', label: 'Build and keep ideas' },
];

export const CAPABILITIES = [
  {
    group: 'night',
    tool: 'Slate',
    title: 'Scan a whole night',
    what: "A date's games, the top and bottom 10 points Matchups, and each game's injury counts.",
    prompt: 'What stands out on the March 20, 2026 slate?',
    answer:
      'Boston at Memphis holds 8 of the top 10 points Matchups; Neemias Queta leads at +8% vs league.',
    card: true,
  },
  {
    group: 'night',
    tool: 'Matchup',
    title: 'Break down one game',
    what: "Both teams' top scores and each defense's three softest and three toughest spots.",
    prompt: 'Break down DET @ CHA on April 10, 2026.',
    answer:
      'Charlotte allows the most to off-screen shooters (25th, +16% vs league) and pick-and-roll ball handlers (26th).',
    card: true,
  },
  {
    group: 'night',
    tool: 'Injury report',
    title: 'Read the injury report',
    what: 'The official report by date or team, with each player’s minutes per game so you know who matters.',
    prompt: "Who's out on March 20, 2026?",
    answer:
      '70 players across 6 games. Biggest absences: Anthony Edwards (35.0 min), Cade Cunningham (33.9).',
    card: true,
  },
  {
    group: 'night',
    tool: 'Board',
    title: 'Every posted line',
    what: 'Each DFS app, prediction market and sportsbook’s line and price in one market across a slate, or every market in one game. It never picks a side.',
    prompt: 'Where do the books disagree on points in WAS @ DET tonight?',
    answer:
      'All 8 players with lines. Cade Cunningham is 25.5 everywhere but Polymarket’s 24.5; Alex Sarr runs from 11.5 down to 9.5 at Novig.',
  },
  {
    group: 'matchup',
    tool: 'Matchup',
    title: 'Any stat, not just points',
    what: 'Fifteen markets, from rebounds and threes to PRA and steals plus blocks, each with its Season and Last 15 score.',
    prompt: "Show Cade Cunningham's assists matchup against Charlotte.",
    answer:
      'On the completed 2025-26 season: −3% vs league, and the Last 15 agrees (−14%). His rim assists are 49% of the total; Charlotte ranks 16th there.',
    card: true,
  },
  {
    group: 'matchup',
    tool: 'Matchup',
    title: 'No game needed',
    what: 'An Unscheduled Matchup: any player or team against any opponent, any day, offseason included.',
    prompt: "Show Cade Cunningham's matchup against Charlotte.",
    answer:
      'On the completed 2025-26 season: points +0.4% vs league. The edge is his pick-and-roll: 37% of his plays, and Charlotte ranks 26th against it.',
    card: true,
  },
  {
    group: 'matchup',
    tool: 'Matchup',
    title: 'See how he scores',
    what: 'His Diet in every Base: shot types, zones, play types, assist locations and rebound types, against the league share.',
    prompt: "What does Cade Cunningham's shot diet look like against Charlotte?",
    answer:
      'On the completed 2025-26 season: pick-and-roll ball handler on 37% of his plays (league 18%); pull-ups are 40% of his shots (league 24%).',
  },
  {
    group: 'matchup',
    tool: 'Defense ranks',
    title: 'Rank every defense',
    what: 'Every team’s rank, value and % vs league in one Defense Sheet base, most allowed first.',
    prompt: 'Who allowed the most Restricted Area makes in 2025-26?',
    answer:
      'Washington, 21.07 per 48 (30th, +24.7% vs league); Detroit allowed the second fewest, 13.45 (2nd, −20.4%).',
  },
  {
    group: 'matchup',
    tool: 'Defense by position',
    title: 'Compare defenses by position',
    what: 'See how guards, wings and bigs performed against each team compared with their usual rates in the same minutes.',
    prompt: 'Which defense gave opposing bigs the biggest rebounding boost in 2025-26?',
    answer:
      'Washington ranked 30th. Opposing bigs finished 16.08% above their expected rebound total for those minutes. As a group, they averaged 14.29 rebounds per game.',
  },
  {
    group: 'history',
    tool: 'Game logs',
    title: 'Against defenses like tonight’s',
    what: "Pass a Matchup's driver straight into the game logs, ranked on exactly the same metric.",
    prompt:
      'Before DET @ CHA on April 10, 2026, how had Cade done against the 10 defenses that allow the most pick-and-roll points?',
    answer: '21 games: 26.1 points against 24.4 for his season.',
  },
  {
    group: 'history',
    tool: 'Game logs',
    title: 'Stack the filters',
    what: 'Several opponent ranks at once, plus home or away, minutes, one opponent and a date window.',
    prompt:
      'Jalen Duren at home last season against teams that allow the most rebounds and the most roll-man points.',
    answer: '3 games, flagged as a thin sample: 15.0 rebounds against 10.5 for his season.',
  },
  {
    group: 'history',
    tool: 'Game logs',
    title: 'Filter on his own stat line',
    what: 'Keep only games where he hit a mark: 30-point nights, 10-assist games, a usage range.',
    prompt: "Show Cade Cunningham's 35-point games last season.",
    answer: '4 games: 42.3 points, 10.3 rebounds and 10.0 assists in 39.8 minutes.',
  },
  {
    group: 'history',
    tool: 'Game logs',
    title: 'With or without a teammate',
    what: 'Only games where named teammates played, or only games they missed.',
    prompt: 'How did Daniss Jenkins do in the games Cade Cunningham missed last season?',
    answer:
      '18 games: 17.3 points and 7.9 assists in 34.0 minutes, against 9.3 and 3.9 for his season.',
  },
  {
    group: 'history',
    tool: 'Game logs',
    title: 'Count games over a line',
    what: 'Over a line you name, the posted line for his next game, or each game’s stored closing line.',
    prompt:
      'Has Jaime Jaquez beaten his closing lines against the 10 worst transition defenses last season?',
    answer: 'Over his DraftKings closing line in 17 of 27 games (25 had a line); 4 of his last 5.',
  },
  {
    group: 'history',
    tool: 'Season stats',
    title: 'A whole past season',
    what: 'Per-game averages, shooting, TS%, usage and totals for 2023-24 or 2024-25. No playoffs or career totals.',
    prompt: 'How did Jokić do in 2024-25?',
    answer:
      '70 games for Denver: 29.6 points, 12.8 rebounds and 10.2 assists on 66.3% true shooting and 28.5% usage.',
  },
  {
    group: 'roles',
    tool: 'Rotation',
    title: "A player's role lately",
    what: 'Starts, minutes, stints and minutes by quarter, recent against the season.',
    prompt: "How did Ausar Thompson's minutes look at the end of last season?",
    answer:
      'Started all of his last 5, at 25.4 minutes against 23.1 for the season; closed none of them.',
  },
  {
    group: 'roles',
    tool: 'Rotation',
    title: 'Every stint of one game',
    what: 'Who played when, for both teams, with each stretch’s in and out clock.',
    prompt: 'Show the rotation for DET @ CHA on April 10, 2026.',
    answer:
      'Ronald Holland II closed from the bench with 21.0 minutes; Jalen Duren played 0.5 minutes in the third.',
    card: true,
  },
  {
    group: 'roles',
    tool: 'Rotation',
    title: 'The whole team without a player',
    what: 'Every teammate’s starts, minutes and per-game stats in the games one or more players missed.',
    prompt: "How did Detroit's players do without Cade Cunningham last season?",
    answer:
      'Jenkins: 16 starts in 18 games, 17.3 points and 7.9 assists. Huerter: 22.8 minutes, up from 11.4.',
  },
  {
    group: 'roles',
    tool: 'On/off',
    title: 'While he sits',
    what: "A team's per-36 rates and usage with chosen players on or off the floor.",
    prompt: 'How did Daniss Jenkins play with Cade Cunningham off the floor last season?',
    answer:
      'With Cade off the floor, Jenkins posted 22.5% usage and 7.5 assists per 36 in 1,197 minutes. Across all his minutes he had 21.3% usage and 6.9 assists per 36.',
    card: true,
  },
  {
    group: 'roles',
    tool: 'Injury Scenarios',
    title: 'Who benefits on the report',
    what: 'Every teammate of every listed player, scored in the games he missed and the minutes he sat.',
    prompt: 'Which teammates moved when the injured players sat on March 20, 2026?',
    answer: '44 flagged spots, led by Jenkins’ assists with Cade out.',
  },
  {
    group: 'ideas',
    tool: 'Backtest',
    title: 'Test a type of player',
    what: 'Describe players by their Diet and see how everyone who fit did against an opponent.',
    prompt:
      'Backtest players who ran 25% or more of their plays in transition against Washington last season.',
    answer: '35 players over 79 games: +1.2 points against their own average, above it in 49%.',
    card: true,
  },
  {
    group: 'ideas',
    tool: 'Backtest',
    title: 'Add conditions',
    what: "Narrow the opponent's games: a date range, a defender's minutes, each player's own minutes.",
    prompt: 'Backtest rim-heavy players against OKC last season in games Chet Holmgren sat.',
    answer:
      '13 of OKC’s 82 games kept. Rebounds +1.1 against their own average (above it in 54%); points flat.',
    card: true,
  },
  {
    group: 'ideas',
    tool: 'Targets',
    title: 'Your Targets on a date',
    what: 'Your saved Targets resolved against a Slate: which opponents play and which players fit.',
    prompt: 'Which players fit my Targets today?',
    answer:
      'Each fitting player with his shares, the league share and the opponent’s rank, plus each Target’s Backtest.',
    card: true,
  },
  {
    group: 'ideas',
    tool: 'Save Target',
    title: 'Keep an idea as a Target',
    what: 'Save a Backtest you like to your account, to check on every Slate in the web app.',
    prompt: 'Save that as a Target.',
    answer: 'Created in your account, with a link to open it.',
    writes: true,
  },
  {
    group: 'ideas',
    tool: 'Edit Target',
    title: 'Change a saved Target',
    what: 'Change one Target’s note, stat columns, Qualifiers or Conditions. Anything you don’t name stays as it was.',
    prompt: 'Add a rebounds column to my NOP vs Big Target.',
    answer:
      'Stat columns were PTS and PTS/36; now PTS, PTS/36, REB and REB/36, still graded by PTS.',
    writes: true,
  },
  {
    group: 'ideas',
    tool: 'Delete Target',
    title: 'Delete a Target',
    what: 'Delete one Target at a time, after checking its title. When you could mean more than one, it lists them and asks first.',
    prompt: 'Delete my NOP vs Big Target.',
    answer:
      'Deleted “NOP vs Big”. There is no undo, but the answer gives its rule, columns and note so you can save it again.',
    writes: true,
  },
  {
    group: 'ideas',
    tool: 'Save Filter Set',
    title: 'Keep game-log filters',
    what: 'Save the filters from a game-log answer so they open in the web app’s Log Workspace.',
    prompt: 'Save these filters as "Duren at home vs bad rebounding".',
    answer: 'Saved to your account under that name. It only creates; it never edits or deletes.',
    writes: true,
  },
  {
    group: 'ideas',
    tool: 'Publish report',
    title: 'Publish your research',
    what: 'Turn a finished answer into a page with CourtAI’s own cards, unlisted unless you ask to list it in the Research feed.',
    prompt: 'Publish this as a report and list it in the Research feed.',
    answer:
      '“OG Anunoby Over 5.5 Rebounds — NYK @ CLE (Hart out)” is one: 3 cards at courtai.app/reports/xNAGaFDsn7.',
    writes: true,
  },
];
