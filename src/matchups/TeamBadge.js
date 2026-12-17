// A small team-colour chip with the tricode: our own mark, not a league logo.
import { team } from './teams';
import './TeamBadge.css';

export default function TeamBadge({ tricode, size = 'sm', className = '' }) {
  const t = team(tricode);
  return (
    <span
      className={`team-badge team-badge--${size} ${className}`.trim()}
      style={t ? { '--team': t.color } : undefined}
      title={t?.name}
    >
      {tricode}
    </span>
  );
}
