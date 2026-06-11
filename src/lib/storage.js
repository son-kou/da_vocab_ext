// Extension storage layer using chrome.storage.local
(function() {

  const KEYS = {
    SELECTED_VOCAB: 'selected_vocab',
    OOV_VOCAB: 'oov_vocab',
    WEB_ACTIONS: 'web_actions',
    SETTINGS: 'settings',
  };

  const DEFAULT_SETTINGS = {
    enabledSites: {},
    globalEnabled: false,
    showOov: true,
    showMastered: false,
    clickMode: 'single-click-card-alt-click-mark',
    storePageTitle: false,
    storePageUrlHash: false,
    githubSyncEnabled: false,
    ankiSyncEnabled: false,
  };

  async function getSelectedVocab() {
    const data = await chrome.storage.local.get(KEYS.SELECTED_VOCAB);
    return data[KEYS.SELECTED_VOCAB] || {};
  }

  async function saveSelectedVocab(vocab) {
    await chrome.storage.local.set({ [KEYS.SELECTED_VOCAB]: vocab });
  }

  async function getOovVocab() {
    const data = await chrome.storage.local.get(KEYS.OOV_VOCAB);
    return data[KEYS.OOV_VOCAB] || {};
  }

  async function saveOovVocab(vocab) {
    await chrome.storage.local.set({ [KEYS.OOV_VOCAB]: vocab });
  }

  async function toggleSelectedLemma(lemmaKey, entryData) {
    const vocab = await getSelectedVocab();
    const now = new Date().toISOString();
    if (vocab[lemmaKey]) {
      delete vocab[lemmaKey];
      await saveSelectedVocab(vocab);
      return { selected: false, vocab };
    } else {
      vocab[lemmaKey] = {
        lemma: lemmaKey,
        surfaces: entryData.surfaces || [entryData.surface || lemmaKey],
        zh: entryData.zh || '',
        en: entryData.en || '',
        pos: entryData.pos || '',
        rank: entryData.rank || null,
        source: entryData.source || 'unknown',
        selected: true,
        count: (entryData.count || 0) + 1,
        selectedAt: now,
        updatedAt: now,
      };
      await saveSelectedVocab(vocab);
      return { selected: true, vocab };
    }
  }

  async function isSelected(lemmaKey) {
    const vocab = await getSelectedVocab();
    return !!vocab[lemmaKey];
  }

  async function recordWebAction(action) {
    const data = await chrome.storage.local.get(KEYS.WEB_ACTIONS);
    const actions = data[KEYS.WEB_ACTIONS] || [];
    actions.push({
      id: crypto.randomUUID(),
      ...action,
      timestamp: new Date().toISOString(),
    });
    // Keep max 5000 newest
    const trimmed = actions.slice(-5000);
    await chrome.storage.local.set({ [KEYS.WEB_ACTIONS]: trimmed });
  }

  async function getWebActions() {
    const data = await chrome.storage.local.get(KEYS.WEB_ACTIONS);
    return data[KEYS.WEB_ACTIONS] || [];
  }

  async function getSettings() {
    const data = await chrome.storage.local.get(KEYS.SETTINGS);
    return Object.assign({}, DEFAULT_SETTINGS, data[KEYS.SETTINGS] || {});
  }

  async function saveSettings(settings) {
    const current = await getSettings();
    const merged = Object.assign({}, current, settings);
    await chrome.storage.local.set({ [KEYS.SETTINGS]: merged });
    return merged;
  }

  async function clearSelectedVocab() {
    await chrome.storage.local.remove(KEYS.SELECTED_VOCAB);
  }

  async function clearOovVocab() {
    await chrome.storage.local.remove(KEYS.OOV_VOCAB);
  }

  async function clearWebActions() {
    await chrome.storage.local.remove(KEYS.WEB_ACTIONS);
  }

  async function resetAll() {
    await chrome.storage.local.clear();
  }

  async function exportSelectedVocabJson() {
    const vocab = await getSelectedVocab();
    const oov = await getOovVocab();
    return JSON.stringify({ selected_vocab: vocab, oov_vocab: oov }, null, 2);
  }

  window.DVRStorage = {
    getSelectedVocab,
    saveSelectedVocab,
    getOovVocab,
    saveOovVocab,
    toggleSelectedLemma,
    isSelected,
    recordWebAction,
    getWebActions,
    getSettings,
    saveSettings,
    clearSelectedVocab,
    clearOovVocab,
    clearWebActions,
    resetAll,
    exportSelectedVocabJson,
    KEYS,
  };
})();
