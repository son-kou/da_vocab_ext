// Core vocabulary resolution engine for Danish Vocabulary Reader
(function() {

  let _vocabIndex = null;    // lemma -> {lemma, zh, en, rank, pos}
  let _vocabDetail = null;   // lemma -> {example_da, example_en, ...}
  let _extraVocab = null;    // lemma -> entry
  let _oovIgnore = null;     // Set of strings to treat as non-words
  let _userMastery = null;   // lemma -> mastery level (from Anki snapshot)
  let _loaded = false;

  async function loadData() {
    if (_loaded) return;
    try {
      const base = chrome.runtime.getURL('data/');
      const [idxRes, detRes, extRes, oovRes] = await Promise.all([
        fetch(base + 'vocab_index.json'),
        fetch(base + 'vocab_detail.json'),
        fetch(base + 'extra_vocab.json'),
        fetch(base + 'oov_ignore.json'),
      ]);
      _vocabIndex = await idxRes.json();
      _vocabDetail = await detRes.json();
      _extraVocab = (await extRes.json()) || {};
      const oovList = await oovRes.json();
      _oovIgnore = new Set(Array.isArray(oovList) ? oovList : []);

      // Load user mastery from storage
      const masteryData = await chrome.storage.local.get('user_mastery_snapshot');
      _userMastery = masteryData.user_mastery_snapshot || {};

      _loaded = true;
      window.DVRLogger && window.DVRLogger.info('VocabEngine loaded:', Object.keys(_vocabIndex).length, 'entries');
    } catch (err) {
      window.DVRLogger && window.DVRLogger.error('VocabEngine load error:', err);
      // Set safe defaults so we don't crash
      _vocabIndex = {};
      _vocabDetail = {};
      _extraVocab = {};
      _oovIgnore = new Set();
      _userMastery = {};
      _loaded = true;
    }
  }

  async function ensureLoaded() {
    if (!_loaded) await loadData();
  }

  async function resolveDanishToken(surface, userState) {
    await ensureLoaded();

    const lower = surface.toLowerCase();
    userState = userState || {};

    // Skip OOV ignore list
    if (_oovIgnore.has(lower)) {
      return {
        surface, normalized: lower, lemma: lower,
        source: 'ignored', entry: null, masteryLevel: null,
        selected: false, confidence: 1.0,
        explanation: 'In OOV ignore list', isOov: false, isProperNoun: false
      };
    }

    // 1. Exact surface hit
    if (_vocabIndex[surface]) {
      return buildResult(surface, surface, _vocabIndex[surface], 'main', userState, 1.0);
    }

    // 2. Lowercase normalized hit
    if (_vocabIndex[lower]) {
      return buildResult(surface, lower, _vocabIndex[lower], 'main', userState, 1.0);
    }

    // 3. Conservative morphology fallback
    const morphLemma = window.DVRMorphology && window.DVRMorphology.danishMorphFallback(surface, _vocabIndex);
    if (morphLemma && _vocabIndex[morphLemma]) {
      return buildResult(surface, morphLemma, _vocabIndex[morphLemma], 'main-morphology', userState, 0.85);
    }

    // 4. Extra vocab
    if (_extraVocab[lower]) {
      return buildResult(surface, lower, _extraVocab[lower], 'extra', userState, 0.9);
    }

    // 5. Selected vocab from storage
    const selected = await window.DVRStorage.getSelectedVocab();
    if (selected[lower]) {
      return buildResult(surface, lower, selected[lower], 'selected', userState, 0.8);
    }

    // 6. Check if proper noun (starts uppercase, not first in sentence)
    if (surface[0] === surface[0].toUpperCase() && surface[0] !== surface[0].toLowerCase()) {
      return {
        surface, normalized: lower, lemma: surface,
        source: 'proper', entry: null, masteryLevel: null,
        selected: false, confidence: 0.5,
        explanation: 'Possible proper noun', isOov: false, isProperNoun: true
      };
    }

    // 7. OOV placeholder
    return {
      surface, normalized: lower, lemma: lower,
      source: 'oov', entry: null, masteryLevel: null,
      selected: false, confidence: 0.0,
      explanation: 'Not in Basic Danish 8000', isOov: true, isProperNoun: false
    };
  }

  function buildResult(surface, lemma, entry, source, userState, confidence) {
    const masteryLevel = _userMastery[lemma] || null;
    const selected = !!(userState.selectedVocab && userState.selectedVocab[lemma]);
    return {
      surface,
      normalized: lemma,
      lemma,
      source,
      entry: entry ? { ...entry } : null,
      masteryLevel,
      selected,
      confidence,
      explanation: null,
      isOov: false,
      isProperNoun: false,
    };
  }

  function getDetail(lemma) {
    return _vocabDetail && (_vocabDetail[lemma] || null);
  }

  function isLoaded() { return _loaded; }

  // Expose debug function on window
  async function debugResolveWord(word) {
    const result = await resolveDanishToken(word, {});
    console.log('[DVR Debug] resolveWord:', word, '->', result);
    return result;
  }

  window.DVRVocabEngine = { loadData, resolveDanishToken, getDetail, isLoaded };

  // Expose global debug interface
  window.DanishVocabReader = window.DanishVocabReader || {};
  window.DanishVocabReader.debugResolveWord = debugResolveWord;
})();
