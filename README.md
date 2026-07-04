# PassReveal

A lightweight Chrome extension that adds a native-looking show/hide eye icon to password fields across the web — useful on legacy sites, banking portals, and internal tools that don't ship their own reveal toggle.

## Privacy

PassReveal runs 100% locally:

- No `host_permissions`, no `fetch`/`XMLHttpRequest`, no remote scripts, no analytics.
- The only permissions are `storage` (to remember your on/off and per-site preferences in `chrome.storage.local`) and `activeTab` (so the popup can show the current tab's hostname when you open it).
- The content script is injected statically via the manifest's `content_scripts` entry, which does **not** require `host_permissions` — that's only needed for programmatic injection or cross-origin network calls, neither of which this extension does.

## How it works

- A content script scans every page for `input[type="password"]` elements and injects an inline SVG eye icon next to each one.
- **Smart Detection** skips injection when a site already has its own reveal toggle (matched via `aria-label`/class/data-attribute heuristics), a hidden "twin" text input pattern, or clear evidence of an existing icon already occupying that space.
- A `MutationObserver` catches password fields added later by SPA frameworks (React, Next.js, etc.).
- Clicking the icon flips the field between `password` and `text`, preserving focus and cursor position.
- `all_frames: true` lets the same logic run inside iframes (common for embedded login/payment widgets) — content script injection isn't subject to CORS, so this works even for cross-origin iframes.

## Icon theming (site-based, not OS-based)

The eye icon's color matches **the website's own light/dark theme**, not your operating system's dark mode setting — a page in light mode gets a dark icon (and vice versa) even if your OS is set to dark, and a page can be dark while your OS is light.

Detection runs per field, in this order:
1. Explicit signals on `<html>`/`<body>` — `data-theme`/`data-color-mode` attributes, class names containing "dark"/"light", or the CSS `color-scheme` property.
2. Falling back to the effective background color behind the input itself (walking up the DOM until a non-transparent background is found, then computing its relative luminance).

A `MutationObserver` watches for the page changing its own theme (e.g. the site's own dark-mode toggle) and recolors already-injected icons live, without needing a reload.

If detection ever guesses wrong, the popup's **"Icon theme on this site"** control lets you force Light or Dark (or go back to Auto) for the current hostname — applied instantly, no reload needed.

## Popup

- Global on/off switch.
- Per-site disable button, scoped to the current tab's hostname.
- Per-site icon theme override: Auto / Light / Dark (see above).
- Turning the extension off (globally or per-site) removes injected icons on the open tab immediately. Turning it back on takes effect on the next page load.

## Load the extension

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.

## Manual QA

Open `test/test-page.html` (e.g. via `file://` or a local static server) and walk through each numbered section — see the plan/test checklist for expected behavior per section (skip cases, RTL, SPA injection, autofill, tiny inputs, etc).

## Known limitations

- Inputs inside a **closed shadow DOM** (`{mode: 'closed'}`) cannot be reached by any content script.
- Non-`http(s)` pages (`chrome://`, `file://` without file access enabled) are not supported by the popup's per-site controls.
- Per-site disable matches on exact hostname (e.g. `www.example.com` and `example.com` are treated separately).

## Assets

`icons/source.svg` is the hand-authored source for the toolbar icon, exported once to `icon16.png` / `icon32.png` / `icon48.png` / `icon128.png` via `rsvg-convert`. There is no build step — all files are loaded as-is.
