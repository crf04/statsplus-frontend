/*
 * PROTOTYPE — throwaway. See ./README.md.
 *
 * The variant rides the URL *hash*: on `/` the query string IS the Filter Set,
 * and a parameter the app cannot decode turns the page into a refusal.
 */
import { useEffect, useState } from 'react';

export const VARIANTS = {
  O: 'Today',
  A: 'Two columns in the table',
  B: 'Its own Tracking view',
  C: 'With the chart',
};
export const VARIANT_KEYS = Object.keys(VARIANTS);

const readHash = () =>
  new URLSearchParams(typeof window === 'undefined' ? '' : window.location.hash.replace(/^#/, ''));

// The public no-login build: captured data, a fake signed-in user, always on.
export const PROTO_STANDALONE = process.env.REACT_APP_PROTOTYPE === 'tracking';

export const isPrototypeActive = () =>
  PROTO_STANDALONE ||
  (process.env.NODE_ENV !== 'production' && readHash().get('proto') === 'tracking');

const readVariant = () => {
  if (!isPrototypeActive()) return 'O';
  const key = (readHash().get('v') || 'A').toUpperCase();
  return VARIANT_KEYS.includes(key) ? key : 'A';
};

export const useVariant = () => {
  const [variant, setVariant] = useState(readVariant);
  useEffect(() => {
    const onHashChange = () => setVariant(readVariant());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const goTo = (key) => {
    const hash = readHash();
    hash.set('proto', 'tracking');
    hash.set('v', key);
    window.location.hash = hash.toString();
  };
  const step = (delta) => {
    const index = VARIANT_KEYS.indexOf(variant);
    goTo(VARIANT_KEYS[(index + delta + VARIANT_KEYS.length) % VARIANT_KEYS.length]);
  };
  return { variant, goTo, step };
};

/* Counts read as columns; `made`/`att` read as "4/9". */
export const TRACKING_COLUMNS = [
  { key: 'TOUCHES', label: 'Touches', width: '66px' },
  { key: 'PASSES_MADE', label: 'Passes', width: '60px' },
  { key: 'PASSES_RECEIVED', label: 'Received', width: '70px' },
  { key: 'AST', label: 'AST', width: '44px' },
  { key: 'POTENTIAL_AST', label: 'Pot AST', width: '62px' },
  { key: 'SECONDARY_AST', label: 'Hockey AST', width: '88px' },
  { key: 'AST_PTS_CREATED', label: 'AST pts', width: '60px' },
  { key: 'CONTESTED_FGA', made: 'CONTESTED_FGM', label: 'Contested', width: '80px' },
  { key: 'UNCONTESTED_FGA', made: 'UNCONTESTED_FGM', label: 'Open FG', width: '68px' },
  { key: 'RIM_DFGA', made: 'RIM_DFGM', label: 'Rim D', width: '60px' },
  { key: 'DIST_MILES', label: 'Miles', width: '52px' },
];

export const trackingText = (column, row, average = false) => {
  const one = (key) => {
    const value = row?.[key];
    if (value == null) return '–';
    if (key === 'DIST_MILES') return value.toFixed(1);
    return average ? value.toFixed(1) : String(value);
  };
  return column.made ? `${one(column.made)}/${one(column.key)}` : one(column.key);
};
