import { render, screen } from '@testing-library/react';
import TeamBadge from './TeamBadge';

test('a badge shows the tricode and names the team', () => {
  render(<TeamBadge tricode="HOU" />);
  expect(screen.getByText('HOU')).toHaveAttribute('title', 'Houston Rockets');
});

test('an unknown tricode still shows as plain text', () => {
  render(<TeamBadge tricode="XYZ" />);
  expect(screen.getByText('XYZ')).not.toHaveAttribute('title');
});
