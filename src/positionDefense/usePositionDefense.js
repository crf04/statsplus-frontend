import { useEffect, useState } from 'react';
import { loadPositionDefense } from './positionDefenseApi';

const EMPTY = { group: null, depth: null };

// Both splits for a season, each null until it loads or when it has no answer.
// The two are independent: 2025-26 has groups but no depth labels.
export default function usePositionDefense(season) {
  const key = season ?? '';
  const [state, setState] = useState({ key, tables: EMPTY });
  useEffect(() => {
    let live = true;
    setState((current) => (current.key === key ? current : { key, tables: EMPTY }));
    for (const split of ['group', 'depth']) {
      loadPositionDefense(split, season).then((table) => {
        if (!live) return;
        setState((current) =>
          current.key === key ? { key, tables: { ...current.tables, [split]: table } } : current,
        );
      });
    }
    return () => {
      live = false;
    };
  }, [key, season]);
  return state.key === key ? state.tables : EMPTY;
}
