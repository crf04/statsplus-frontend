// All 30 NBA teams: id, tricode, name, primary colour (public brand colours).
export const TEAMS = [
  [1610612737, 'ATL', 'Atlanta Hawks', '#C8102E'],
  [1610612738, 'BOS', 'Boston Celtics', '#007A33'],
  [1610612751, 'BKN', 'Brooklyn Nets', '#111111'],
  [1610612766, 'CHA', 'Charlotte Hornets', '#1D1160'],
  [1610612741, 'CHI', 'Chicago Bulls', '#CE1141'],
  [1610612739, 'CLE', 'Cleveland Cavaliers', '#860038'],
  [1610612742, 'DAL', 'Dallas Mavericks', '#00538C'],
  [1610612743, 'DEN', 'Denver Nuggets', '#0E2240'],
  [1610612765, 'DET', 'Detroit Pistons', '#C8102E'],
  [1610612744, 'GSW', 'Golden State Warriors', '#1D428A'],
  [1610612745, 'HOU', 'Houston Rockets', '#CE1141'],
  [1610612754, 'IND', 'Indiana Pacers', '#002D62'],
  [1610612746, 'LAC', 'LA Clippers', '#C8102E'],
  [1610612747, 'LAL', 'Los Angeles Lakers', '#552583'],
  [1610612763, 'MEM', 'Memphis Grizzlies', '#5D76A9'],
  [1610612748, 'MIA', 'Miami Heat', '#98002E'],
  [1610612749, 'MIL', 'Milwaukee Bucks', '#00471B'],
  [1610612750, 'MIN', 'Minnesota Timberwolves', '#0C2340'],
  [1610612740, 'NOP', 'New Orleans Pelicans', '#0C2340'],
  [1610612752, 'NYK', 'New York Knicks', '#006BB6'],
  [1610612760, 'OKC', 'Oklahoma City Thunder', '#007AC1'],
  [1610612753, 'ORL', 'Orlando Magic', '#0077C0'],
  [1610612755, 'PHI', 'Philadelphia 76ers', '#006BB6'],
  [1610612756, 'PHX', 'Phoenix Suns', '#1D1160'],
  [1610612757, 'POR', 'Portland Trail Blazers', '#C8102E'],
  [1610612758, 'SAC', 'Sacramento Kings', '#5A2D81'],
  [1610612759, 'SAS', 'San Antonio Spurs', '#2B2B2B'],
  [1610612761, 'TOR', 'Toronto Raptors', '#B4002A'],
  [1610612762, 'UTA', 'Utah Jazz', '#3E2680'],
  [1610612764, 'WAS', 'Washington Wizards', '#002B5C'],
].map(([id, tricode, name, color]) => ({ id, tricode, name, color }));

export const byId = Object.fromEntries(TEAMS.map((t) => [t.id, t]));
export const byTricode = Object.fromEntries(TEAMS.map((t) => [t.tricode, t]));
// team(1610612745) or team('HOU') → { id, tricode, name, color }
export const team = (idOrTricode) => byId[idOrTricode] || byTricode[idOrTricode] || null;
