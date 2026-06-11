// DOM scanner: wraps Danish words in span elements for interaction
(function() {

  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION',
    'CODE', 'PRE', 'NOSCRIPT', 'SVG', 'CANVAS', 'MATH',
    'HEAD', 'META', 'LINK', 'TITLE',
  ]);

  const DVR_CLASS = 'dvr-word';
  const PROCESSED_ATTR = 'data-dvr-processed';
  const BATCH_SIZE = 50;

  let _running = false;
  let _observer = null;
  let _debounceTimer = null;
  let _selectedVocab = {};

  function isSkippable(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    if (SKIP_TAGS.has(node.tagName)) return true;
    if (node.isContentEditable) return true;
    if (node.closest && node.closest('.dvr-card, .dvr-word, [data-dvr-processed]')) return true;
    if (node.classList && node.classList.contains(DVR_CLASS)) return true;
    if (node.classList && node.classList.contains('dvr-card')) return true;
    return false;
  }

  async function scanPage(selectedVocab) {
    if (_running) return;
    _running = true;
    _selectedVocab = selectedVocab || {};

    try {
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_SKIP;
            if (isSkippable(parent)) return NodeFilter.FILTER_SKIP;
            if (parent.hasAttribute(PROCESSED_ATTR)) return NodeFilter.FILTER_SKIP;
            if (parent.closest('[data-dvr-processed]')) return NodeFilter.FILTER_SKIP;
            if (node.textContent.trim().length === 0) return NodeFilter.FILTER_SKIP;
            return NodeFilter.FILTER_ACCEPT;
          }
        }
      );

      const textNodes = [];
      let n;
      while ((n = walker.nextNode())) {
        textNodes.push(n);
      }

      window.DVRLogger && window.DVRLogger.info(`DomScanner: found ${textNodes.length} text nodes`);

      // Process in batches
      await processBatch(textNodes, 0);
    } finally {
      _running = false;
    }
  }

  async function processBatch(nodes, startIdx) {
    const end = Math.min(startIdx + BATCH_SIZE, nodes.length);
    const batch = nodes.slice(startIdx, end);

    for (const node of batch) {
      if (!node.parentElement || !document.body.contains(node)) continue;
      await processTextNode(node);
    }

    if (end < nodes.length) {
      // Yield to browser
      await new Promise(resolve => {
        if (typeof requestIdleCallback !== 'undefined') {
          requestIdleCallback(() => resolve(), { timeout: 500 });
        } else {
          setTimeout(resolve, 0);
        }
      });
      await processBatch(nodes, end);
    }
  }

  async function processTextNode(textNode) {
    const text = textNode.textContent;
    const tokens = window.DVRTokenizer.tokenize(text);
    if (tokens.length === 0) return;

    const parent = textNode.parentElement;
    if (!parent || parent.hasAttribute(PROCESSED_ATTR)) return;

    // Resolve all tokens
    const resolvedTokens = await Promise.all(
      tokens.map(t => window.DVRVocabEngine.resolveDanishToken(t.surface, { selectedVocab: _selectedVocab }))
    );

    // Build fragment
    const fragment = document.createDocumentFragment();
    let lastIndex = 0;

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const resolved = resolvedTokens[i];

      // Skip ignored words
      if (resolved.source === 'ignored') continue;

      // Text before this token
      if (token.offset > lastIndex) {
        fragment.appendChild(document.createTextNode(text.slice(lastIndex, token.offset)));
      }

      const span = buildWordSpan(token.surface, resolved);
      fragment.appendChild(span);
      lastIndex = token.offset + token.surface.length;
    }

    // Remaining text
    if (lastIndex < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
    }

    parent.replaceChild(fragment, textNode);
    parent.setAttribute(PROCESSED_ATTR, '1');
  }

  function buildWordSpan(surface, resolved) {
    const span = document.createElement('span');
    span.textContent = surface;
    span.dataset.surface = surface;
    span.dataset.lemma = resolved.lemma;
    span.dataset.source = resolved.source;

    const classes = [DVR_CLASS];

    if (resolved.source === 'main' || resolved.source === 'main-morphology') {
      classes.push('dvr-word-main');
    } else if (resolved.source === 'extra') {
      classes.push('dvr-word-extra');
    } else if (resolved.isOov) {
      classes.push('dvr-word-oov');
    } else if (resolved.isProperNoun) {
      classes.push('dvr-word-proper');
    }

    if (resolved.selected || _selectedVocab[resolved.lemma]) {
      classes.push('dvr-word-selected');
    }

    if (resolved.masteryLevel) {
      classes.push('dvr-word-mastered');
    }

    span.className = classes.join(' ');
    return span;
  }

  function updateHighlightsForLemma(lemma, isSelected) {
    document.querySelectorAll(`.dvr-word[data-lemma="${CSS.escape(lemma)}"]`).forEach(el => {
      el.classList.toggle('dvr-word-selected', isSelected);
    });
  }

  function getPageStats() {
    const words = document.querySelectorAll('.dvr-word');
    const lemmaSet = new Set();
    const selectedSet = new Set();
    let oovCount = 0;

    words.forEach(w => {
      lemmaSet.add(w.dataset.lemma);
      if (w.classList.contains('dvr-word-selected')) selectedSet.add(w.dataset.lemma);
      if (w.classList.contains('dvr-word-oov')) oovCount++;
    });

    return {
      totalWords: words.length,
      uniqueLemmas: lemmaSet.size,
      selectedOnPage: selectedSet.size,
      oovOnPage: oovCount,
    };
  }

  function teardown() {
    if (_observer) { _observer.disconnect(); _observer = null; }
    clearTimeout(_debounceTimer);
    // Remove all word spans
    document.querySelectorAll('.dvr-word').forEach(span => {
      const text = document.createTextNode(span.textContent);
      span.parentNode.replaceChild(text, span);
    });
    document.querySelectorAll('[data-dvr-processed]').forEach(el => {
      el.removeAttribute(PROCESSED_ATTR);
    });
    _running = false;
  }

  function setupMutationObserver(selectedVocab) {
    if (_observer) _observer.disconnect();
    _observer = new MutationObserver((mutations) => {
      const hasNewContent = mutations.some(m => m.addedNodes.length > 0);
      if (!hasNewContent) return;
      clearTimeout(_debounceTimer);
      _debounceTimer = setTimeout(() => scanPage(selectedVocab), 1000);
    });
    _observer.observe(document.body, { childList: true, subtree: true });
  }

  window.DVRDomScanner = {
    scanPage,
    teardown,
    setupMutationObserver,
    updateHighlightsForLemma,
    getPageStats,
  };
})();
