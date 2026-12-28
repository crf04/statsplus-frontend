import { useEffect, useState } from 'react';
import { fetchPositionDefense } from './positionDefenseApi';

const EMPTY = { group: null, depth: null };
const BOTH = ['group', 'depth'];

// The splits for a season (both unless named), each null until it loads or
// when it has no answer (a failed read hides its block). Every stat comes in
// one answer per split, so changing stat, player or defense reads nothing; a
// new visit reads again. The two are independent: 2025-26 has groups but no
// depth labels.
export default function usePositionDefense(season, splits = BOTH) {
  const names = splits.join();
  const key = `${season ?? ''}|${names}`;
  const [state, setState] = useState({ key, tables: EMPTY });
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setState((current) => (current.key === key ? current : { key, tables: EMPTY }));
    for (const split of names.split(',')) {
      fetchPositionDefense(split, { season, signal })
        .catch(() => null)
        .then((table) => {
          if (signal.aborted) return;
          setState((current) =>
            current.key === key ? { key, tables: { ...current.tables, [split]: table } } : current,
          );
        });
    }
    return () => controller.abort();
  }, [key, names, season]);
  return state.key === key ? state.tables : EMPTY;
}
