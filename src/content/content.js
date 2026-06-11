// Danish Vocabulary Reader — content script
// Injected on-demand by the service worker when user enables on a page.
(function() {
  'use strict';

  // Prevent double-injection
  if (window.__DVR_INJECTED__) return;
  window.__DVR_INJECTED__ = true;

  let _enabled = false;
  let _selectedVocab = {};

  async function init() {
    window.DVRLogger && window.DVRLogger.info('Content script init');

    // Load selected vocab for highlighting
    _selectedVocab = await window.DVRStorage.getSelectedVocab();

    // Init card component with toggle callback
    window.DVRCard.init(handleToggleSelected);

    // Load vocab data
    await window.DVRVocabEngine.loadData();

    // Scan page
    await enable();

    // Listen for messages from background / popup
    chrome.runtime.onMessage.addListener(handleMessage);
  }

  async function enable() {
    if (_enabled) return;
    _enabled = true;

    _selectedVocab = await window.DVRStorage.getSelectedVocab();
    await window.DVRDomScanner.scanPage(_selectedVocab);
    window.DVRDomScanner.setupMutationObserver(_selectedVocab);

    document.addEventListener('click', handlePageClick, true);

    // Notify popup of stats
    sendStatsToPopup();
  }

  function disable() {
    if (!_enabled) return;
    _enabled = false;
    document.removeEventListener('click', handlePageClick, true);
    window.DVRCard.closeCard();
    window.DVRDomScanner.teardown();
  }

  function handleMessage(message, sender, sendResponse) {
    if (message.type === 'DVR_DISABLE') {
      disable();
      sendResponse({ ok: true });
    } else if (message.type === 'DVR_RESCAN') {
      window.DVRDomScanner.teardown();
      enable().then(() => sendResponse({ ok: true }));
      return true;
    } else if (message.type === 'DVR_GET_STATS') {
      sendResponse(window.DVRDomScanner.getPageStats());
    }
  }

  async function handlePageClick(e) {
    const target = e.target;
    if (!target.classList.contains('dvr-word')) return;

    // Don't steal Cmd/Ctrl clicks (link behavior)
    if (e.metaKey || e.ctrlKey) return;

    // Don't steal during text selection (mousedown -> mousemove -> click sequence)
    const sel = window.getSelection();
    if (sel && sel.toString().length > 0) return;

    e.stopPropagation();
    e.preventDefault();

    const surface = target.dataset.surface;
    const lemma = target.dataset.lemma;
    const source = target.dataset.source;

    const resolved = await window.DVRVocabEngine.resolveDanishToken(surface, { selectedVocab: _selectedVocab });

    if (e.altKey) {
      // Alt+click: toggle need-study
      await handleToggleSelected(resolved);
    } else {
      // Normal click: show/close card
      window.DVRCard.showCard(resolved, target);
    }
  }

  async function handleToggleSelected(token) {
    const result = await window.DVRStorage.toggleSelectedLemma(token.lemma, {
      surfaces: [token.surface],
      zh: token.entry && token.entry.zh,
      en: token.entry && token.entry.en,
      pos: token.entry && token.entry.pos,
      rank: token.entry && token.entry.rank,
      source: token.source,
    });

    _selectedVocab = result.vocab;
    const isSelected = result.selected;

    // Update all highlights on page
    window.DVRDomScanner.updateHighlightsForLemma(token.lemma, isSelected);

    // Update card button if open
    window.DVRCard.updateCardSelectedState(token.lemma, isSelected);

    // Record web action
    const settings = await window.DVRStorage.getSettings();
    await window.DVRStorage.recordWebAction({
      lemma: token.lemma,
      surface: token.surface,
      action: isSelected ? 'mark_need_study' : 'unmark',
      source: token.source,
      pageDomain: settings.storePageUrlHash ? location.hostname : '',
      pageTitle: settings.storePageTitle ? document.title : '',
    });

    // If Google auto-sync enabled, debounce
    if (settings.googleAutoSync) {
      scheduleAutoSync();
    }

    sendStatsToPopup();
  }

  let _syncTimer = null;
  function scheduleAutoSync() {
    clearTimeout(_syncTimer);
    _syncTimer = setTimeout(async () => {
      const result = await window.DVRGoogleSheetsSync.syncAllWithGoogleSheet();
      window.DVRLogger && window.DVRLogger.info('Auto-sync result:', result);
    }, 5000);
  }

  function sendStatsToPopup() {
    const stats = window.DVRDomScanner.getPageStats();
    chrome.runtime.sendMessage({ type: 'DVR_STATS_UPDATE', stats }).catch(() => {});
  }

  // Start
  init().catch(err => {
    window.DVRLogger && window.DVRLogger.error('Content init error:', err);
  });
})();
