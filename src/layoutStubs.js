// jsdom has neither API; the filter panel measures itself with both. Imported by
// the tests that render it, so every other test still runs without them.
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.matchMedia = () => ({ matches: false });
