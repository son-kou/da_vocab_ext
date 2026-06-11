// Background service worker for Danish Vocabulary Reader

const INJECT_SKIP_PATTERNS = [
  /^chrome:\/\//,
  /^chrome-extension:\/\//,
  /^edge:\/\//,
  /^about:/,
  /^browser:\/\//,
  /^devtools:\/\//,
  /^moz-extension:\/\//,
];

function canInjectIntoUrl(url) {
  if (!url) return false;
  return !INJECT_SKIP_PATTERNS.some(p => p.test(url));
}

// Listen for messages from popup/content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'ENABLE_ON_PAGE') {
    handleEnableOnPage(message, sender, sendResponse);
    return true; // keep channel open for async
  }
  if (message.type === 'DISABLE_ON_PAGE') {
    handleDisableOnPage(message, sender, sendResponse);
    return true;
  }
  if (message.type === 'GET_TAB_STATUS') {
    handleGetTabStatus(message, sender, sendResponse);
    return true;
  }
  if (message.type === 'RESCAN_PAGE') {
    handleRescanPage(message, sender, sendResponse);
    return true;
  }
});

async function handleEnableOnPage(message, sender, sendResponse) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) { sendResponse({ ok: false, error: 'No active tab' }); return; }
    if (!canInjectIntoUrl(tab.url)) {
      sendResponse({ ok: false, error: 'Cannot inject into this page type' });
      return;
    }

    // Inject CSS
    await chrome.scripting.insertCSS({
      target: { tabId: tab.id },
      files: ['src/content/content.css'],
    });

    // Inject content script
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['src/lib/logger.js', 'src/lib/storage.js', 'src/lib/tokenizer.js',
              'src/lib/morphology.js', 'src/lib/vocabEngine.js', 'src/lib/domScanner.js',
              'src/lib/card.js', 'src/content/content.js'],
    });

    // Mark tab as enabled in storage
    const key = `tab_enabled_${tab.id}`;
    await chrome.storage.session.set({ [key]: true });

    sendResponse({ ok: true });
  } catch (err) {
    sendResponse({ ok: false, error: err.message });
  }
}

async function handleDisableOnPage(message, sender, sendResponse) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) { sendResponse({ ok: false, error: 'No active tab' }); return; }

    // Send disable message to content script
    await chrome.tabs.sendMessage(tab.id, { type: 'DVR_DISABLE' });

    const key = `tab_enabled_${tab.id}`;
    await chrome.storage.session.remove(key);

    sendResponse({ ok: true });
  } catch (err) {
    sendResponse({ ok: false, error: err.message });
  }
}

async function handleGetTabStatus(message, sender, sendResponse) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) { sendResponse({ ok: false, status: 'unknown' }); return; }

    const supported = canInjectIntoUrl(tab.url);
    const key = `tab_enabled_${tab.id}`;
    const data = await chrome.storage.session.get(key);
    const enabled = !!data[key];

    sendResponse({ ok: true, supported, enabled, tabId: tab.id, tabUrl: tab.url });
  } catch (err) {
    sendResponse({ ok: false, error: err.message });
  }
}

async function handleRescanPage(message, sender, sendResponse) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) { sendResponse({ ok: false }); return; }
    await chrome.tabs.sendMessage(tab.id, { type: 'DVR_RESCAN' });
    sendResponse({ ok: true });
  } catch (err) {
    sendResponse({ ok: false, error: err.message });
  }
}

// Clean up session flags when tabs close
chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(`tab_enabled_${tabId}`);
});
