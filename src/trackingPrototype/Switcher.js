/* PROTOTYPE — throwaway. Floating variant bar; ← / → step through variants. */
import { useEffect } from 'react';
import { VARIANTS, VARIANT_KEYS } from './mode';
import './proto.css';

const Switcher = ({ variant, goTo, step }) => {
  useEffect(() => {
    const onKey = (event) => {
      if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);
  // Each variant changes a different part of a long page, so bring that part up.
  useEffect(() => {
    const timer = setTimeout(() => {
      const part = document.querySelector(
        variant === 'C' ? '[aria-label="Tracking strip"]' : '.game-logs-main',
      );
      if (!part) return;
      window.scrollTo({ top: part.getBoundingClientRect().top + window.scrollY - 90 });
    }, 400);
    return () => clearTimeout(timer);
  }, [variant]);
  return (
    <div className="ls-proto-switcher" role="toolbar" aria-label="Tracking variants">
      <button type="button" aria-label="Previous variant" onClick={() => step(-1)}>
        ‹
      </button>
      {VARIANT_KEYS.map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === variant}
          className={key === variant ? 'is-on' : ''}
          onClick={() => goTo(key)}
        >
          {key}
        </button>
      ))}
      <button type="button" aria-label="Next variant" onClick={() => step(1)}>
        ›
      </button>
      <span>{VARIANTS[variant]}</span>
    </div>
  );
};

export default Switcher;
