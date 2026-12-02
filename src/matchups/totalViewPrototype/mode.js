/*
 * PROTOTYPE — throwaway (branch prototype/matchup-total-view). A total view of
 * the Defense Sheet in place of the 1σ / 2σ filter. The variant rides the URL
 * hash (#proto=total&v=A) so the page's own query string is untouched.
 */
import { useEffect, useState } from 'react';

export const VARIANT_KEYS = ['O', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'P', 'Q', 'R'];
export const VARIANT_NAMES = {
  O: 'Today (σ filter)',
  A: 'Heat grid, every row',
  B: 'σ strip per category',
  C: 'Gives up / average / takes away',
  D: 'Both defenses, mirrored',
  E: 'Market × team matrix',
  F: 'Chart: shot zones on the court',
  G: 'Chart: radar of both defenses',
  H: 'Chart: soft spot × who uses it',
  I: 'Chart: dumbbell, both defenses',
  J: 'Players: who to target + why',
  K: 'Players: board, every category',
  L: 'Defense map, every category',
  M: 'Team defense + player board',
  N: 'Spots feed: target / fade cards',
  P: 'One category at a time, player matrix',
  Q: 'Player cards',
  R: 'Soft spots × players bubble chart',
};

const readHash = () =>
  new URLSearchParams(typeof window === 'undefined' ? '' : window.location.hash.replace(/^#/, ''));

export const PROTO_STANDALONE = process.env.REACT_APP_PROTOTYPE === 'total';

export const isPrototypeActive = () =>
  PROTO_STANDALONE ||
  (process.env.NODE_ENV !== 'production' && readHash().get('proto') === 'total');

const readVariant = () => {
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
    hash.set('proto', 'total');
    hash.set('v', key);
    window.location.hash = hash.toString();
  };
  const step = (delta) => {
    const index = VARIANT_KEYS.indexOf(variant);
    goTo(VARIANT_KEYS[(index + delta + VARIANT_KEYS.length) % VARIANT_KEYS.length]);
  };
  return { variant, step };
};

export function PrototypeSwitcher() {
  const { variant, step } = useVariant();
  useEffect(() => {
    const onKey = (event) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable="true"]') !== null
      )
        return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="tv-proto-switcher" role="group" aria-label="Prototype variant">
      <button type="button" onClick={() => step(-1)} aria-label="Previous variant">
        ←
      </button>
      <span>
        <b>{variant}</b> {VARIANT_NAMES[variant]}
      </span>
      <button type="button" onClick={() => step(1)} aria-label="Next variant">
        →
      </button>
    </div>
  );
}
