// Google Sheets sync for Danish Vocabulary Reader
// Uses chrome.identity.getAuthToken (OAuth 2.0, no manual token paste needed)
(function() {

  const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

  // Sheet tab names
  const TABS = {
    SELECTED: 'selected_vocab',
    OOV: 'oov_vocab',
    ACTIONS: 'web_actions',
    MASTERY: 'mastery_snapshot',
    META: 'sync_meta',
  };

  // Column headers for each tab
  const HEADERS = {
    SELECTED: ['lemma','surfaces_json','zh','en','pos','rank','source','selected','count','mastery_level','first_seen','updated_at'],
    OOV: ['lemma','surfaces_json','zh','en','source_json','status','selected','count','first_seen','updated_at'],
    ACTIONS: ['action_id','lemma','surface','action','source','page_domain','timestamp'],
    MASTERY: ['lemma','level','interval','reps','lapses','ease','deck','updated_at'],
    META: ['key','value','updated_at'],
  };

  function isConfigured() {
    // Check if manifest has a real client_id (not placeholder)
    const manifest = chrome.runtime.getManifest();
    const clientId = manifest.oauth2 && manifest.oauth2.client_id;
    return clientId && clientId !== '__GOOGLE_OAUTH_CLIENT_ID__';
  }

  async function getSpreadsheetId() {
    const data = await chrome.storage.local.get('google_spreadsheet_id');
    return data.google_spreadsheet_id || null;
  }

  async function getGoogleAuthToken(interactive = true) {
    if (!isConfigured()) {
      throw new Error('Google OAuth not configured. Add your client_id to manifest.json. See README for setup instructions.');
    }
    return new Promise((resolve, reject) => {
      chrome.identity.getAuthToken({ interactive }, (token) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(token);
        }
      });
    });
  }

  async function sheetsRequest(method, path, body, token) {
    const url = SHEETS_BASE + path;
    const opts = {
      method,
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    };
    if (body) opts.body = JSON.stringify(body);
    const resp = await fetch(url, opts);
    if (resp.status === 401) {
      // Token expired — remove and retry once with fresh token
      chrome.identity.removeCachedAuthToken({ token });
      throw new Error('Auth token expired. Please try again.');
    }
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(`Sheets API ${method} ${path} failed: ${resp.status} ${err.error?.message || ''}`);
    }
    return resp.json();
  }

  async function readSheetRange(spreadsheetId, range, token) {
    const path = `/${spreadsheetId}/values/${encodeURIComponent(range)}`;
    const result = await sheetsRequest('GET', path, null, token);
    return result.values || [];
  }

  async function appendSheetRows(spreadsheetId, range, rows, token) {
    const path = `/${spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
    return sheetsRequest('POST', path, { values: rows }, token);
  }

  async function clearAndWriteSheet(spreadsheetId, range, rows, token) {
    // Clear existing range first
    const clearPath = `/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`;
    await sheetsRequest('POST', clearPath, {}, token);
    // Write new data
    const path = `/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
    return sheetsRequest('PUT', path, { values: rows }, token);
  }

  async function testGoogleConnection() {
    if (!isConfigured()) {
      return { ok: false, error: 'Google OAuth not configured — see README to set up client_id in manifest.json' };
    }
    try {
      const token = await getGoogleAuthToken(true);
      // Verify we can reach Sheets API
      const resp = await fetch('https://www.googleapis.com/oauth2/v1/tokeninfo?access_token=' + token);
      const info = await resp.json();
      return { ok: true, email: info.email, scope: info.scope };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  // ─── Row conversion helpers ───────────────────────────────────────────────

  function selectedVocabToRows(vocab) {
    const rows = [HEADERS.SELECTED];
    for (const [lemma, entry] of Object.entries(vocab)) {
      rows.push([
        lemma,
        JSON.stringify(entry.surfaces || []),
        entry.zh || '',
        entry.en || '',
        entry.pos || '',
        entry.rank || '',
        entry.source || '',
        entry.selected ? 'true' : 'false',
        entry.count || 0,
        entry.mastery_level || '',
        entry.selectedAt || '',
        entry.updatedAt || '',
      ]);
    }
    return rows;
  }

  function rowsToSelectedVocab(rows) {
    if (rows.length < 2) return {};
    const headers = rows[0];
    const vocab = {};
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const obj = {};
      headers.forEach((h, idx) => { obj[h] = row[idx] || ''; });
      if (!obj.lemma) continue;
      vocab[obj.lemma] = {
        lemma: obj.lemma,
        surfaces: tryParseJson(obj.surfaces_json, [obj.lemma]),
        zh: obj.zh,
        en: obj.en,
        pos: obj.pos,
        rank: obj.rank ? Number(obj.rank) : null,
        source: obj.source,
        selected: obj.selected === 'true',
        count: Number(obj.count) || 0,
        mastery_level: obj.mastery_level || null,
        selectedAt: obj.first_seen || null,
        updatedAt: obj.updated_at || null,
      };
    }
    return vocab;
  }

  function oovVocabToRows(vocab) {
    const rows = [HEADERS.OOV];
    for (const [lemma, entry] of Object.entries(vocab)) {
      rows.push([
        lemma,
        JSON.stringify(entry.surfaces || []),
        entry.zh || '待补充',
        entry.en || '',
        JSON.stringify(entry.source_info || {}),
        entry.status || 'pending',
        entry.selected ? 'true' : 'false',
        entry.count || 0,
        entry.selectedAt || '',
        entry.updatedAt || '',
      ]);
    }
    return rows;
  }

  function rowsToOovVocab(rows) {
    if (rows.length < 2) return {};
    const headers = rows[0];
    const vocab = {};
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const obj = {};
      headers.forEach((h, idx) => { obj[h] = row[idx] || ''; });
      if (!obj.lemma) continue;
      vocab[obj.lemma] = {
        lemma: obj.lemma,
        surfaces: tryParseJson(obj.surfaces_json, [obj.lemma]),
        zh: obj.zh || '待补充',
        en: obj.en || '',
        status: obj.status || 'pending',
        selected: obj.selected === 'true',
        count: Number(obj.count) || 0,
        selectedAt: obj.first_seen || null,
        updatedAt: obj.updated_at || null,
      };
    }
    return vocab;
  }

  function webActionsToRows(actions) {
    const rows = [HEADERS.ACTIONS];
    for (const a of actions) {
      rows.push([
        a.id || '',
        a.lemma || '',
        a.surface || '',
        a.action || '',
        a.source || '',
        a.pageDomain || '',
        a.timestamp || '',
      ]);
    }
    return rows;
  }

  function tryParseJson(str, fallback) {
    try { return JSON.parse(str); } catch { return fallback; }
  }

  // ─── Merge strategies ─────────────────────────────────────────────────────

  function mergeSelectedVocab(remote, local) {
    const merged = Object.assign({}, remote);
    const now = new Date().toISOString();
    for (const [key, localEntry] of Object.entries(local)) {
      if (!merged[key]) {
        merged[key] = localEntry;
      } else {
        const remoteEntry = merged[key];
        const localNewer = (localEntry.updatedAt || '') > (remoteEntry.updatedAt || '');
        // Never overwrite manually-reviewed zh/en from remote with empty local
        const zh = (remoteEntry.zh && !localEntry.zh) ? remoteEntry.zh : (localNewer ? localEntry.zh : remoteEntry.zh);
        const en = (remoteEntry.en && !localEntry.en) ? remoteEntry.en : (localNewer ? localEntry.en : remoteEntry.en);
        const surfaces = [...new Set([...(remoteEntry.surfaces || []), ...(localEntry.surfaces || [])])];
        merged[key] = {
          ...remoteEntry,
          ...localEntry,
          zh, en, surfaces,
          count: Math.max(Number(remoteEntry.count) || 0, Number(localEntry.count) || 0),
          updatedAt: localNewer ? localEntry.updatedAt : remoteEntry.updatedAt,
          selectedAt: remoteEntry.selectedAt || localEntry.selectedAt,
        };
      }
    }
    return merged;
  }

  function mergeOovVocab(remote, local) {
    const merged = Object.assign({}, remote);
    for (const [key, localEntry] of Object.entries(local)) {
      if (!merged[key]) {
        merged[key] = localEntry;
      } else {
        const remoteEntry = merged[key];
        // Never overwrite reviewed zh/en with "待补充"
        const zh = (remoteEntry.zh && remoteEntry.zh !== '待补充') ? remoteEntry.zh : localEntry.zh;
        const en = remoteEntry.en || localEntry.en;
        merged[key] = { ...remoteEntry, ...localEntry, zh, en };
      }
    }
    return merged;
  }

  // ─── Public sync functions ────────────────────────────────────────────────

  async function pullSelectedVocabFromSheet() {
    const [token, sheetId] = await Promise.all([getGoogleAuthToken(true), getSpreadsheetId()]);
    if (!sheetId) throw new Error('No spreadsheet ID configured');
    const rows = await readSheetRange(sheetId, `${TABS.SELECTED}!A:L`, token);
    return rowsToSelectedVocab(rows);
  }

  async function pushSelectedVocabToSheet() {
    const [token, sheetId, local] = await Promise.all([
      getGoogleAuthToken(true), getSpreadsheetId(), window.DVRStorage.getSelectedVocab()
    ]);
    if (!sheetId) throw new Error('No spreadsheet ID configured');
    // Pull remote, merge, push
    const remoteRows = await readSheetRange(sheetId, `${TABS.SELECTED}!A:L`, token);
    const remote = rowsToSelectedVocab(remoteRows);
    const merged = mergeSelectedVocab(remote, local);
    await clearAndWriteSheet(sheetId, `${TABS.SELECTED}!A:L`, selectedVocabToRows(merged), token);
    await window.DVRStorage.saveSelectedVocab(merged);
    return merged;
  }

  async function appendWebActionsToSheet() {
    const [token, sheetId, actions] = await Promise.all([
      getGoogleAuthToken(true), getSpreadsheetId(), window.DVRStorage.getWebActions()
    ]);
    if (!sheetId) throw new Error('No spreadsheet ID configured');
    if (!actions.length) return { ok: true, count: 0 };

    // Read existing action IDs to deduplicate
    const existingRows = await readSheetRange(sheetId, `${TABS.ACTIONS}!A:A`, token);
    const existingIds = new Set(existingRows.slice(1).map(r => r[0]));

    const newActions = actions.filter(a => !existingIds.has(a.id));
    if (newActions.length === 0) return { ok: true, count: 0 };

    const rows = newActions.map(a => [
      a.id, a.lemma || '', a.surface || '', a.action || '',
      a.source || '', a.pageDomain || '', a.timestamp || '',
    ]);
    await appendSheetRows(sheetId, `${TABS.ACTIONS}!A:G`, rows, token);
    return { ok: true, count: newActions.length };
  }

  async function syncAllWithGoogleSheet() {
    if (!isConfigured()) {
      return { ok: false, error: 'Google OAuth not configured. See README to add client_id to manifest.json.' };
    }
    const sheetId = await getSpreadsheetId();
    if (!sheetId) {
      return { ok: false, error: 'No spreadsheet ID configured. Set it in Options.' };
    }

    try {
      const token = await getGoogleAuthToken(true);

      // Pull and merge selected vocab
      const [selRows, oovRows, localOov] = await Promise.all([
        readSheetRange(sheetId, `${TABS.SELECTED}!A:L`, token),
        readSheetRange(sheetId, `${TABS.OOV}!A:J`, token),
        window.DVRStorage.getOovVocab(),
      ]);

      const remoteSelected = rowsToSelectedVocab(selRows);
      const remoteOov = rowsToOovVocab(oovRows);
      const localSelected = await window.DVRStorage.getSelectedVocab();

      const mergedSelected = mergeSelectedVocab(remoteSelected, localSelected);
      const mergedOov = mergeOovVocab(remoteOov, localOov);

      // Push merged data back
      await Promise.all([
        clearAndWriteSheet(sheetId, `${TABS.SELECTED}!A:L`, selectedVocabToRows(mergedSelected), token),
        clearAndWriteSheet(sheetId, `${TABS.OOV}!A:J`, oovVocabToRows(mergedOov), token),
      ]);

      // Append new web actions
      const actionsResult = await appendWebActionsToSheet();

      // Update local storage with merged data
      await Promise.all([
        window.DVRStorage.saveSelectedVocab(mergedSelected),
        window.DVRStorage.saveOovVocab(mergedOov),
      ]);

      // Write sync meta
      const now = new Date().toISOString();
      const metaRows = [
        HEADERS.META,
        ['last_sync', now, now],
        ['selected_count', Object.keys(mergedSelected).length, now],
        ['oov_count', Object.keys(mergedOov).length, now],
        ['ext_version', chrome.runtime.getManifest().version, now],
      ];
      await clearAndWriteSheet(sheetId, `${TABS.META}!A:C`, metaRows, token);

      return {
        ok: true,
        syncedAt: now,
        selected: Object.keys(mergedSelected).length,
        oov: Object.keys(mergedOov).length,
        newActions: actionsResult.count,
      };
    } catch (err) {
      window.DVRLogger && window.DVRLogger.error('Google Sheets sync error:', err);
      return { ok: false, error: err.message };
    }
  }

  window.DVRGoogleSheetsSync = {
    isConfigured,
    getSpreadsheetId,
    getGoogleAuthToken,
    testGoogleConnection,
    readSheetRange,
    appendSheetRows,
    pullSelectedVocabFromSheet,
    pushSelectedVocabToSheet,
    appendWebActionsToSheet,
    syncAllWithGoogleSheet,
    TABS,
    HEADERS,
  };
})();
