document.addEventListener('DOMContentLoaded', async () => {
  const globalToggle = document.getElementById('global-toggle');
  const hostnameEl = document.getElementById('site-hostname');
  const siteButton = document.getElementById('site-toggle-btn');
  const themeFieldset = document.getElementById('theme-segmented');
  const themeSegmented = themeFieldset.querySelector('.pr-segmented');
  const themeButtons = Array.from(themeFieldset.querySelectorAll('.pr-seg-btn'));

  let currentHostname = null;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab && tab.url ? safeParseUrl(tab.url) : null;

  if (url && (url.protocol === 'http:' || url.protocol === 'https:')) {
    currentHostname = url.hostname;
    hostnameEl.textContent = currentHostname;
  } else {
    hostnameEl.textContent = 'Not available on this page';
    siteButton.disabled = true;
    themeSegmented.classList.add('pr-disabled');
  }

  chrome.storage.local.get(PR_DEFAULTS, (prefs) => {
    globalToggle.checked = prefs.enabled;
    updateSiteButtonLabel(prefs.disabledSites);
    updateThemeButtons(prefs.themeOverrides[currentHostname] || 'auto');
  });

  globalToggle.addEventListener('change', () => {
    chrome.storage.local.set({ enabled: globalToggle.checked });
  });

  siteButton.addEventListener('click', () => {
    if (!currentHostname) return;
    chrome.storage.local.get(PR_DEFAULTS, (prefs) => {
      const set = new Set(prefs.disabledSites);
      if (set.has(currentHostname)) {
        set.delete(currentHostname);
      } else {
        set.add(currentHostname);
      }
      const disabledSites = Array.from(set);
      chrome.storage.local.set({ disabledSites }, () => {
        updateSiteButtonLabel(disabledSites);
      });
    });
  });

  themeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!currentHostname) return;
      const choice = btn.dataset.theme;
      chrome.storage.local.get(PR_DEFAULTS, (prefs) => {
        const themeOverrides = { ...prefs.themeOverrides };
        if (choice === 'auto') {
          delete themeOverrides[currentHostname];
        } else {
          themeOverrides[currentHostname] = choice;
        }
        chrome.storage.local.set({ themeOverrides }, () => {
          updateThemeButtons(choice);
        });
      });
    });
  });

  function updateSiteButtonLabel(disabledSites) {
    if (!currentHostname || siteButton.disabled) return;
    const isDisabled = disabledSites.includes(currentHostname);
    siteButton.textContent = isDisabled ? `Enable on ${currentHostname}` : `Disable on ${currentHostname}`;
  }

  function updateThemeButtons(activeChoice) {
    themeButtons.forEach((btn) => {
      btn.classList.toggle('pr-seg-active', btn.dataset.theme === activeChoice);
    });
  }

  function safeParseUrl(value) {
    try {
      return new URL(value);
    } catch (e) {
      return null;
    }
  }
});
