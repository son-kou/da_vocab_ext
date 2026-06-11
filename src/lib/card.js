// Meaning card component for Danish Vocabulary Reader
(function() {

  let _currentCard = null;
  let _currentLemma = null;
  let _onToggleSelected = null;

  const DDO_BASE = 'https://ordnet.dk/ddo/ordbog?query=';
  const WIKTIONARY_BASE = 'https://da.wiktionary.org/wiki/';
  const GT_BASE = 'https://translate.google.com/?sl=da&tl=zh-CN&text=';

  function init(toggleSelectedCallback) {
    _onToggleSelected = toggleSelectedCallback;
    // Close card on click outside
    document.addEventListener('click', (e) => {
      if (_currentCard && !_currentCard.contains(e.target) && !e.target.classList.contains('dvr-word')) {
        closeCard();
      }
    }, true);
    // Close on Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && _currentCard) closeCard();
    });
  }

  function showCard(resolvedToken, anchorEl) {
    // If card is open for the same word, close it
    if (_currentLemma === resolvedToken.lemma && _currentCard) {
      closeCard();
      return;
    }
    // Close any open card first
    if (_currentCard) closeCard();

    _currentLemma = resolvedToken.lemma;
    const card = buildCard(resolvedToken);
    document.body.appendChild(card);
    _currentCard = card;

    positionCard(card, anchorEl);

    // Mark word as card-open
    document.querySelectorAll('.dvr-word').forEach(el => {
      if (el.dataset.lemma === resolvedToken.lemma) {
        el.classList.add('dvr-word-card-open');
      }
    });
  }

  function closeCard() {
    if (_currentCard) {
      _currentCard.remove();
      _currentCard = null;
    }
    document.querySelectorAll('.dvr-word-card-open').forEach(el => {
      el.classList.remove('dvr-word-card-open');
    });
    _currentLemma = null;
  }

  function updateCardSelectedState(lemma, isSelected) {
    if (!_currentCard || _currentLemma !== lemma) return;
    const btn = _currentCard.querySelector('.dvr-card-toggle-btn');
    if (btn) {
      btn.textContent = isSelected ? '移除未掌握' : '加入未掌握';
      btn.classList.toggle('dvr-btn-selected', isSelected);
    }
  }

  function buildCard(token) {
    const { surface, lemma, entry, source, selected, isOov, isProperNoun, masteryLevel, confidence } = token;
    const detail = window.DVRVocabEngine.getDetail(lemma);

    const card = document.createElement('div');
    card.className = 'dvr-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Danish word meaning');

    const isMain = source === 'main' || source === 'main-morphology' || source === 'extra' || source === 'selected';

    // Header
    const header = document.createElement('div');
    header.className = 'dvr-card-header';

    const lemmaEl = document.createElement('span');
    lemmaEl.className = 'dvr-card-lemma';
    lemmaEl.textContent = lemma;
    header.appendChild(lemmaEl);

    // Surface != lemma indicator
    if (surface.toLowerCase() !== lemma.toLowerCase() && source === 'main-morphology') {
      const surfaceEl = document.createElement('span');
      surfaceEl.className = 'dvr-card-surface';
      surfaceEl.textContent = `(${surface} → ${lemma})`;
      header.appendChild(surfaceEl);
    }

    // Source badge
    const badge = document.createElement('span');
    badge.className = 'dvr-card-badge';
    if (isOov) {
      badge.textContent = '8000外';
      badge.classList.add('dvr-badge-oov');
    } else if (isProperNoun) {
      badge.textContent = '专有名词';
      badge.classList.add('dvr-badge-proper');
    } else if (source === 'extra') {
      badge.textContent = '补充词汇';
      badge.classList.add('dvr-badge-extra');
    } else {
      badge.textContent = 'Basic Danish 8000';
      badge.classList.add('dvr-badge-main');
    }
    header.appendChild(badge);

    card.appendChild(header);

    // Close button
    const closeBtn = document.createElement('button');
    closeBtn.className = 'dvr-card-close';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.addEventListener('click', (e) => { e.stopPropagation(); closeCard(); });
    card.appendChild(closeBtn);

    // Body
    const body = document.createElement('div');
    body.className = 'dvr-card-body';

    if (entry) {
      // POS
      if (entry.pos) {
        const posEl = document.createElement('div');
        posEl.className = 'dvr-card-pos';
        posEl.textContent = entry.pos;
        body.appendChild(posEl);
      }

      // Chinese meaning
      if (entry.zh) {
        const zhEl = document.createElement('div');
        zhEl.className = 'dvr-card-zh';
        zhEl.textContent = entry.zh;
        body.appendChild(zhEl);
      }

      // English meaning
      if (entry.en) {
        const enEl = document.createElement('div');
        enEl.className = 'dvr-card-en';
        enEl.textContent = entry.en;
        body.appendChild(enEl);
      }

      // Rank
      if (entry.rank) {
        const rankEl = document.createElement('div');
        rankEl.className = 'dvr-card-rank';
        rankEl.textContent = `Rank #${entry.rank}`;
        body.appendChild(rankEl);
      }
    } else {
      // OOV or proper noun
      const placeholder = document.createElement('div');
      placeholder.className = 'dvr-card-zh';
      placeholder.textContent = isProperNoun ? '专有名词' : '待补充 — 不在主词表';
      body.appendChild(placeholder);
    }

    // Mastery badge
    if (masteryLevel) {
      const masteryEl = document.createElement('div');
      masteryEl.className = 'dvr-card-mastery';
      masteryEl.textContent = `掌握: ${masteryLevel}`;
      body.appendChild(masteryEl);
    }

    // Detail: example sentence
    if (detail && detail.example_da) {
      const exSection = document.createElement('div');
      exSection.className = 'dvr-card-example';
      exSection.textContent = detail.example_da;
      body.appendChild(exSection);
    }

    card.appendChild(body);

    // Footer: actions
    const footer = document.createElement('div');
    footer.className = 'dvr-card-footer';

    // Toggle selected button
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'dvr-card-toggle-btn' + (selected ? ' dvr-btn-selected' : '');
    toggleBtn.textContent = selected ? '移除未掌握' : '加入未掌握';
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (_onToggleSelected) _onToggleSelected(token);
    });
    footer.appendChild(toggleBtn);

    // External links
    const links = document.createElement('div');
    links.className = 'dvr-card-links';

    const ddoLink = document.createElement('a');
    ddoLink.href = DDO_BASE + encodeURIComponent(lemma);
    ddoLink.target = '_blank';
    ddoLink.rel = 'noopener noreferrer';
    ddoLink.textContent = 'DDO';
    ddoLink.className = 'dvr-card-link';
    links.appendChild(ddoLink);

    const wikiLink = document.createElement('a');
    wikiLink.href = WIKTIONARY_BASE + encodeURIComponent(lemma);
    wikiLink.target = '_blank';
    wikiLink.rel = 'noopener noreferrer';
    wikiLink.textContent = 'Wiktionary';
    wikiLink.className = 'dvr-card-link';
    links.appendChild(wikiLink);

    footer.appendChild(links);
    card.appendChild(footer);

    return card;
  }

  function positionCard(card, anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    const scrollX = window.scrollX || document.documentElement.scrollLeft;
    const scrollY = window.scrollY || document.documentElement.scrollTop;

    let top = rect.bottom + scrollY + 6;
    let left = rect.left + scrollX;

    // Keep inside viewport
    const vw = document.documentElement.clientWidth;
    const cardW = 320;
    if (left + cardW > vw + scrollX) {
      left = Math.max(scrollX + 4, vw + scrollX - cardW - 8);
    }

    card.style.top = `${top}px`;
    card.style.left = `${left}px`;

    // After rendering, check if it goes below viewport
    requestAnimationFrame(() => {
      const cardRect = card.getBoundingClientRect();
      const vh = document.documentElement.clientHeight;
      if (cardRect.bottom > vh) {
        const newTop = rect.top + scrollY - cardRect.height - 6;
        if (newTop > scrollY) {
          card.style.top = `${newTop}px`;
        }
      }
    });
  }

  function getCurrentLemma() { return _currentLemma; }
  function isCardOpen() { return !!_currentCard; }

  window.DVRCard = { init, showCard, closeCard, updateCardSelectedState, getCurrentLemma, isCardOpen };
})();
