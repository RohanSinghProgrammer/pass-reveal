// PassReveal content script — injects a show/hide eye icon into password fields.
// Runs 100% locally: no fetch, no XHR, no remote resources.

(function () {
  let mutationPending = false;
  let themeOverride = null; // 'light' | 'dark' | null (null = auto-detect)
  const injectedPairs = []; // { input, icon } — used to live-recolor icons on theme changes

  function parseRGB(colorStr) {
    const m = colorStr && colorStr.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const parts = m[1].split(',').map((s) => parseFloat(s.trim()));
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  }

  function relativeLuminance({ r, g, b }) {
    const [rs, gs, bs] = [r, g, b].map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
  }

  function findEffectiveBackground(el) {
    let node = el;
    while (node) {
      const bg = parseRGB(getComputedStyle(node).backgroundColor);
      if (bg && bg.a > 0.05) return bg;
      node = node.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 }; // no opaque ancestor found — assume light
  }

  function detectDocumentThemeHint() {
    const root = document.documentElement;
    const body = document.body;
    const haystack = [
      root.getAttribute('data-theme'),
      root.getAttribute('data-color-mode'),
      body && body.getAttribute('data-theme'),
      root.className,
      body && body.className
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (/\bdark\b/.test(haystack)) return 'dark';
    if (/\blight\b/.test(haystack)) return 'light';

    const colorScheme = getComputedStyle(root).colorScheme || '';
    const hasDark = colorScheme.includes('dark');
    const hasLight = colorScheme.includes('light');
    if (hasDark && !hasLight) return 'dark';
    if (hasLight && !hasDark) return 'light';

    return null;
  }

  function detectSiteTheme(input) {
    const hint = detectDocumentThemeHint();
    if (hint) return hint;
    const bg = findEffectiveBackground(input);
    return relativeLuminance(bg) < 0.5 ? 'dark' : 'light';
  }

  function applyIconTheme(input, icon) {
    const theme = themeOverride || detectSiteTheme(input);
    const colors = PR_ICON_COLORS[theme] || PR_ICON_COLORS.light;
    icon.style.setProperty('--pr-icon-color', colors.base);
    icon.style.setProperty('--pr-icon-hover-color', colors.hover);
  }

  function reapplyTheme() {
    injectedPairs.forEach(({ input, icon }) => applyIconTheme(input, icon));
  }

  function observeThemeChanges() {
    const observer = new MutationObserver(() => reapplyTheme());
    const attributeFilter = ['class', 'data-theme', 'data-color-mode', 'style'];
    observer.observe(document.documentElement, { attributes: true, attributeFilter });
    if (document.body) {
      observer.observe(document.body, { attributes: true, attributeFilter });
    }
  }

  function getSearchScope(input) {
    const nearest = input.closest('div, span, label');
    if (nearest) return nearest.parentElement || nearest;
    return input.parentElement || document.body;
  }

  function hasNativeToggleNearby(input) {
    const scope = getSearchScope(input);
    const candidates = scope.querySelectorAll('button, [role="button"], span[tabindex], svg, i, a');
    const rx = /(show|hide|reveal|toggle)[\s_-]*password|password[\s_-]*(show|hide|reveal|toggle)/i;
    const looseRx = /password-toggle|show-password|toggle-password|pw-eye|\beye\b/i;

    for (const el of candidates) {
      const ariaLabel = el.getAttribute('aria-label') || '';
      const title = el.getAttribute('title') || '';
      const className = el.className && el.className.toString ? el.className.toString() : '';
      const dataAttrs = Array.from(el.attributes || [])
        .filter((a) => a.name.startsWith('data-'))
        .map((a) => a.value)
        .join(' ');
      const haystack = `${ariaLabel} ${title} ${className} ${dataAttrs}`.toLowerCase();

      if (rx.test(haystack) || looseRx.test(haystack)) return true;
      if (el.hasAttribute('aria-pressed') && /password/i.test(haystack)) return true;
    }
    return false;
  }

  function hasHiddenTextTwin(input) {
    const scope = getSearchScope(input);
    const texts = scope.querySelectorAll('input[type="text"]');
    for (const t of texts) {
      const sameName = t.name && input.name && t.name === input.name;
      const relatedId = t.id && input.id && (t.id.includes(input.id) || input.id.includes(t.id));
      if (!sameName && !relatedId) continue;
      const style = getComputedStyle(t);
      const isHidden = t.hidden || style.display === 'none' || style.visibility === 'hidden';
      if (isHidden) return true;
    }
    return false;
  }

  function hasLargeRightPaddingWithAdjacentElement(input) {
    const style = getComputedStyle(input);
    const paddingRight = parseFloat(style.paddingRight) || 0;
    if (paddingRight < 28) return false;

    const parent = input.parentElement;
    if (!parent) return false;
    const siblings = Array.from(parent.children).filter((c) => c !== input);
    const inputRect = input.getBoundingClientRect();

    return siblings.some((sib) => {
      const r = sib.getBoundingClientRect();
      const overlapsRightEdge = r.right >= inputRect.right - 40 && r.left < inputRect.right;
      const withinVerticalBand = r.top < inputRect.bottom && r.bottom > inputRect.top;
      return overlapsRightEdge && withinVerticalBand;
    });
  }

  function shouldSkipInjection(input) {
    if (hasNativeToggleNearby(input)) return true;
    if (hasHiddenTextTwin(input)) return true;
    if (hasLargeRightPaddingWithAdjacentElement(input)) return true;
    const rect = input.getBoundingClientRect();
    if (rect.width > 0 && rect.width < PR_MIN_INPUT_WIDTH) return true;
    return false;
  }

  function buildIcon(isRTL) {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('width', '18');
    icon.setAttribute('height', '18');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '1.8');
    icon.setAttribute('stroke-linecap', 'round');
    icon.setAttribute('stroke-linejoin', 'round');
    icon.setAttribute('class', PR_ICON_CLASS + (isRTL ? ' pr-rtl' : ''));
    icon.setAttribute('role', 'button');
    icon.setAttribute('tabindex', '0');
    icon.setAttribute('aria-label', 'Show password');
    icon.setAttribute('aria-pressed', 'false');
    icon.innerHTML = PR_EYE_OFF_SVG;
    return icon;
  }

  function toggleVisibility(input, icon) {
    const showing = input.type === 'password';
    const start = input.selectionStart;
    const end = input.selectionEnd;

    input.type = showing ? 'text' : 'password';
    icon.innerHTML = showing ? PR_EYE_SVG : PR_EYE_OFF_SVG;
    icon.setAttribute('aria-label', showing ? 'Hide password' : 'Show password');
    icon.setAttribute('aria-pressed', showing ? 'true' : 'false');

    input.focus();
    try {
      input.setSelectionRange(start, end);
    } catch (e) {
      // Some input types disallow selection ranges mid type-swap; safe to ignore.
    }
  }

  function injectIcon(input) {
    const parent = input.parentElement;
    if (!parent) return;

    const parentPos = getComputedStyle(parent).position;
    const parentRect = parent.getBoundingClientRect();
    const inputRect = input.getBoundingClientRect();
    const parentTightlyBoundsInput =
      Math.abs(parentRect.width - inputRect.width) < 8 && Math.abs(parentRect.height - inputRect.height) < 8;

    let container;
    if (['relative', 'absolute', 'fixed', 'sticky'].includes(parentPos) && parentTightlyBoundsInput) {
      container = parent;
    } else {
      const inputStyle = getComputedStyle(input);
      container = document.createElement('span');
      container.className = PR_WRAPPER_CLASS;
      container.style.display = inputStyle.display === 'inline' ? 'inline-block' : inputStyle.display;
      container.style.position = 'relative';
      container.style.width = inputStyle.width;
      container.style.verticalAlign = inputStyle.verticalAlign;

      input.parentNode.insertBefore(container, input);
      container.appendChild(input);
      input.style.width = '100%';
      input.style.boxSizing = inputStyle.boxSizing;
    }

    const isRTL = getComputedStyle(input).direction === 'rtl' || document.dir === 'rtl';
    const icon = buildIcon(isRTL);

    const paddingRight = parseFloat(getComputedStyle(input).paddingRight) || 0;
    if (paddingRight > 16) {
      icon.style[isRTL ? 'left' : 'right'] = paddingRight - 4 + 'px';
    }

    container.appendChild(icon);
    applyIconTheme(input, icon);
    injectedPairs.push({ input, icon });

    icon.addEventListener('click', () => toggleVisibility(input, icon));
    icon.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleVisibility(input, icon);
      }
    });
  }

  function processInput(input) {
    if (input.hasAttribute(PR_PROCESSED_ATTR)) return;
    input.setAttribute(PR_PROCESSED_ATTR, 'true');
    if (shouldSkipInjection(input)) return;
    injectIcon(input);
  }

  function scanAndProcess(root) {
    if (!root.querySelectorAll) return;
    const selector = `input[type="password"]:not([${PR_PROCESSED_ATTR}])`;
    root.querySelectorAll(selector).forEach(processInput);
  }

  function removeAllInjectedIcons() {
    document.querySelectorAll('.' + PR_ICON_CLASS).forEach((icon) => icon.remove());
    document.querySelectorAll(`[${PR_PROCESSED_ATTR}]`).forEach((input) => {
      if (input.type === 'text') input.type = 'password';
      input.removeAttribute(PR_PROCESSED_ATTR);
    });
    injectedPairs.length = 0;
  }

  function observeMutations() {
    const observer = new MutationObserver((mutations) => {
      if (mutationPending) return;
      mutationPending = true;

      const run = () => {
        mutationPending = false;
        for (const m of mutations) {
          for (const node of m.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.classList && node.classList.contains(PR_ICON_CLASS)) continue;
            if (node.matches && node.matches('input[type="password"]')) processInput(node);
            scanAndProcess(node);
          }
        }
      };

      if ('requestIdleCallback' in window) {
        requestIdleCallback(run, { timeout: 500 });
      } else {
        setTimeout(run, 100);
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  function handleStorageChange(changes, area) {
    if (area !== 'local') return;
    if ('enabled' in changes && changes.enabled.newValue === false) {
      removeAllInjectedIcons();
    }
    if ('disabledSites' in changes) {
      const newList = changes.disabledSites.newValue || [];
      if (newList.includes(location.hostname)) removeAllInjectedIcons();
    }
    if ('themeOverrides' in changes) {
      const overrides = changes.themeOverrides.newValue || {};
      themeOverride = overrides[location.hostname] || null;
      reapplyTheme();
    }
  }

  chrome.storage.local.get(PR_DEFAULTS, (prefs) => {
    if (!prefs.enabled) return;
    if (prefs.disabledSites.includes(location.hostname)) return;

    themeOverride = prefs.themeOverrides[location.hostname] || null;
    scanAndProcess(document);
    observeMutations();
    observeThemeChanges();
  });

  chrome.storage.onChanged.addListener(handleStorageChange);
})();
