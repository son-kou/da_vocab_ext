// Danish text tokenizer
(function() {

  // Danish alphabet includes æ ø å
  const DANISH_WORD_RE = /[a-zA-ZæøåÆØÅ][a-zA-ZæøåÆØÅ'-]*/g;

  // Patterns to skip entirely
  const SKIP_RE = /^(https?:\/\/|www\.|[\d]+|[^a-zA-ZæøåÆØÅ'-].*)$/i;

  function tokenize(text) {
    const tokens = [];
    let match;
    DANISH_WORD_RE.lastIndex = 0;
    while ((match = DANISH_WORD_RE.exec(text)) !== null) {
      const surface = match[0];
      if (surface.length < 2) continue; // skip single chars
      if (SKIP_RE.test(surface)) continue;
      // Skip hyphen-only or apostrophe-only
      if (/^[-']+$/.test(surface)) continue;
      tokens.push({ surface, offset: match.index });
    }
    return tokens;
  }

  function normalizeCase(word) {
    return word.toLowerCase();
  }

  // Check if a word looks like a proper noun (capitalized but not at sentence start)
  function looksLikeProperNoun(surface, offset, fullText) {
    if (surface[0] !== surface[0].toUpperCase()) return false;
    if (offset === 0) return false;
    // Check what comes before
    const before = fullText.slice(Math.max(0, offset - 3), offset);
    // If preceded by sentence-ending punctuation or start of text
    if (/[.!?]\s*$/.test(before) || offset === 0) return false;
    return true;
  }

  window.DVRTokenizer = { tokenize, normalizeCase, looksLikeProperNoun };
})();
