// AnkiConnect sync helper (local, tag-only, no scheduling changes)
(function() {

  const ANKI_URL = 'http://127.0.0.1:8765';
  const TAGS = {
    NEED_STUDY: 'chrome-extension-selected',
    KNOWN: 'webapp-known',
    NEED_STUDY_WEB: 'webapp-need-study',
  };
  const DANISH_DECK_PATTERNS = ['basic danish 8000', 'danish basic 8000', 'danish', 'dansk'];

  async function getAnkiUrl() {
    const data = await chrome.storage.local.get('anki_url');
    return data.anki_url || ANKI_URL;
  }

  async function ankiRequest(action, params, url) {
    const body = { action, version: 6, params: params || {} };
    const resp = await fetch(url || await getAnkiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!resp.ok) throw new Error(`AnkiConnect HTTP ${resp.status}`);
    const data = await resp.json();
    if (data.error) throw new Error(`AnkiConnect error: ${data.error}`);
    return data.result;
  }

  async function testConnection() {
    try {
      const url = await getAnkiUrl();
      const version = await ankiRequest('version', {}, url);
      return { ok: true, version };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async function getDanishDeck() {
    const decks = await ankiRequest('deckNames');
    // Find deck matching any pattern
    for (const pattern of DANISH_DECK_PATTERNS) {
      const match = decks.find(d => d.toLowerCase().includes(pattern));
      if (match) return match;
    }
    return null;
  }

  async function pullMastery() {
    const deck = await getDanishDeck();
    if (!deck) return { ok: false, error: 'No Danish deck found in Anki' };

    const noteIds = await ankiRequest('findNotes', { query: `deck:"${deck}"` });
    if (!noteIds.length) return { ok: true, snapshot: {} };

    const notes = await ankiRequest('notesInfo', { notes: noteIds });
    const snapshot = {};

    for (const note of notes) {
      const lemmaField = note.fields.Lemma || note.fields.Front || note.fields.Word;
      if (!lemmaField) continue;
      const lemma = lemmaField.value.toLowerCase().trim();
      if (!lemma) continue;

      const tags = note.tags || [];
      let level = 'learning';
      if (tags.includes(TAGS.KNOWN) || tags.includes('webapp-known')) level = 'known';
      if (tags.includes(TAGS.NEED_STUDY) || tags.includes(TAGS.NEED_STUDY_WEB)) level = 'need_study';

      snapshot[lemma] = {
        lemma,
        level,
        tags: note.tags,
        noteId: note.noteId,
      };
    }

    // Save snapshot to local storage
    await chrome.storage.local.set({ user_mastery_snapshot: snapshot });
    return { ok: true, snapshot, count: Object.keys(snapshot).length };
  }

  async function applyActionsAsTags() {
    const deck = await getDanishDeck();
    if (!deck) return { ok: false, error: 'No Danish deck found' };

    const selectedVocab = await window.DVRStorage.getSelectedVocab();
    const lemmas = Object.keys(selectedVocab);
    if (!lemmas.length) return { ok: true, updated: 0 };

    let updated = 0;
    for (const lemma of lemmas) {
      try {
        const noteIds = await ankiRequest('findNotes', { query: `deck:"${deck}" (Lemma:"${lemma}" OR Front:"${lemma}" OR Word:"${lemma}")` });
        if (!noteIds.length) continue;
        await ankiRequest('addTags', { notes: noteIds, tags: TAGS.NEED_STUDY });
        updated += noteIds.length;
      } catch (err) {
        window.DVRLogger && window.DVRLogger.warn('AnkiSync: failed for lemma', lemma, err.message);
      }
    }

    return { ok: true, updated };
  }

  window.DVRAnkiSync = { testConnection, pullMastery, applyActionsAsTags, getDanishDeck, TAGS };
})();
