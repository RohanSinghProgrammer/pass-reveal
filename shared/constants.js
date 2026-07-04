// Shared constants for content.js and popup.js. Loaded as a plain script
// (no modules) so both contexts can reference the same globals without a build step.

const PR_DEFAULTS = Object.freeze({
  enabled: true,
  disabledSites: [],
  themeOverrides: {} // hostname -> 'light' | 'dark'. Absent entry = auto-detect.
});

const PR_PROCESSED_ATTR = 'data-passreveal-processed';
const PR_ICON_CLASS = 'passreveal-icon';
const PR_WRAPPER_CLASS = 'passreveal-wrapper';
const PR_MIN_INPUT_WIDTH = 40;

const PR_EYE_SVG = '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/>';
const PR_EYE_OFF_SVG = '<path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.6 21.6 0 0 1 5.06-5.94M9.9 4.24A9.6 9.6 0 0 1 12 4c7 0 11 7 11 7a21.6 21.6 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';

// Icon colors per detected/forced site theme (site-based, not OS-based).
const PR_ICON_COLORS = Object.freeze({
  light: { base: '#6b7280', hover: '#374151' },
  dark: { base: '#9ca3af', hover: '#e5e7eb' }
});
