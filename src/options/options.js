// Options page script for Danish Vocabulary Reader
'use strict';

const $ = id => document.getElementById(id);

async function init() {
  await loadDataStatus();
  await loadSettings();
  await checkOAuthStatus();
  wireButtons();
}

async function loadDataStatus() {
  try {
    const base = chrome.runtime.getURL('data/');
    const [meta, vi, vd] = await Promise.all([
      fetchJson(base + 'build_meta.json').catch(() => null),
      fetchJson(base + 'vocab_index.json').catch(() => null),
      fetchJson(base + 'vocab_detail.json').catch(() => null),
    ]);
    const mastery = await storageGet('user_mastery_snapshot');

    $('ds-vi').textContent = vi ? Object.keys(vi).length.toLocaleString() : '—';
    $('ds-vd').textContent = vd ? Object.keys(vd).length.toLocaleString() : '—';
    $('ds-ev').textContent = (meta && meta.extra_vocab_count != null) ? meta.extra_vocab_count : '—';
    $('ds-um').textContent = mastery ? Object.keys(mastery).length.toLocaleString() : '0';
    $('ds-ts').textContent = (meta && meta.timestamp) ? meta.timestamp : '—';
  } catch (err) {
    console.error('loadDataStatus error:', err);
  }
}

async function checkOAuthStatus() {
  const statusEl = $('oauth-status');
  const box = $('oauth-status-box');
  try {
    const manifest = chrome.runtime.getManifest();
    const clientId = manifest.oauth2 && manifest.oauth2.client_id;
    if (!clientId || clientId === '__GOOGLE_OAUTH_CLIENT_ID__') {
      statusEl.textContent = 'Not configured — add client_id to manifest.json (see README)';
      box.className = 'status-box status-warn';
      return;
    }
    statusEl.textContent = 'OAuth client configured';
    box.className = 'status-box status-ok';
  } catch (e) {
    statusEl.textContent = 'Unknown';
  }
}

async function loadSettings() {
  const data = await chrome.storage.local.get(['settings', 'google_spreadsheet_id', 'anki_url']);
  const s = data.settings || {};

  $('spreadsheet-id').value = data.google_spreadsheet_id || '';
  $('anki-url').value = data.anki_url || 'http://127.0.0.1:8765';
  $('toggle-auto-sync').checked = !!s.googleAutoSync;
  $('toggle-page-title').checked = !!s.storePageTitle;
  $('toggle-page-domain').checked = !!s.storePageUrlHash;
  $('toggle-context').checked = !!s.storeContextSentence;
}

function wireButtons() {
  $('btn-save-sheet-id').addEventListener('click', async () => {
    const id = $('spreadsheet-id').value.trim();
    await chrome.storage.local.set({ google_spreadsheet_id: id });
    showMsg('google-msg', 'Spreadsheet ID saved.', 'success');
  });

  $('btn-test-google').addEventListener('click', async () => {
    showMsg('google-msg', 'Testing Google login…');
    try {
      const token = await new Promise((resolve, reject) => {
        chrome.identity.getAuthToken({ interactive: true }, (t) => {
          chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve(t);
        });
      });
      const resp = await fetch('https://www.googleapis.com/oauth2/v1/tokeninfo?access_token=' + token);
      const info = await resp.json();
      if (info.error) throw new Error(info.error);
      showMsg('google-msg', `Google login OK — ${info.email}`, 'success');
      $('oauth-status').textContent = `Authenticated as ${info.email}`;
      $('oauth-status-box').className = 'status-box status-ok';
    } catch (err) {
      showMsg('google-msg', 'Login failed: ' + err.message, 'error');
    }
  });

  $('btn-test-sheet-read').addEventListener('click', async () => {
    showMsg('google-msg', 'Reading sheet…');
    const sheetId = $('spreadsheet-id').value.trim();
    if (!sheetId) { showMsg('google-msg', 'Enter spreadsheet ID first.', 'error'); return; }
    try {
      const token = await getToken();
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`;
      const resp = await fetch(url, { headers: { 'Authorization': 'Bearer ' + token } });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const tabs = (data.sheets || []).map(s => s.properties.title).join(', ');
      showMsg('google-msg', `Sheet OK. Tabs: ${tabs}`, 'success');
    } catch (err) {
      showMsg('google-msg', 'Read failed: ' + err.message, 'error');
    }
  });

  $('btn-pull-sheet').addEventListener('click', async () => {
    showMsg('google-msg', 'Pulling from Google Sheet…');
    // Sheets sync needs to run in page context (content script), call via background
    // For options page we do it directly here
    try {
      const sheetId = await getSheetId();
      const token = await getToken();
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/selected_vocab!A:L`;
      const resp = await fetch(url, { headers: { 'Authorization': 'Bearer ' + token } });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const rows = data.values || [];
      showMsg('google-msg', `Pulled ${rows.length - 1} rows from selected_vocab.`, 'success');
    } catch (err) {
      showMsg('google-msg', 'Pull failed: ' + err.message, 'error');
    }
  });

  $('btn-push-sheet').addEventListener('click', async () => {
    showMsg('google-msg', 'Pushing to Google Sheet…');
    showMsg('google-msg', 'Open a Danish page, enable the extension, then use popup sync button.', 'error');
  });

  $('btn-full-sync').addEventListener('click', async () => {
    showMsg('google-msg', 'Full sync requires the extension to be active on a page. Open a Danish page, enable the extension, then use the popup Sync button.', 'error');
  });

  $('toggle-auto-sync').addEventListener('change', saveSettings);
  $('toggle-page-title').addEventListener('change', saveSettings);
  $('toggle-page-domain').addEventListener('change', saveSettings);
  $('toggle-context').addEventListener('change', saveSettings);

  $('btn-save-anki-url').addEventListener('click', async () => {
    const url = $('anki-url').value.trim();
    await chrome.storage.local.set({ anki_url: url });
    showMsg('anki-msg', 'Anki URL saved.', 'success');
  });

  $('btn-test-anki').addEventListener('click', async () => {
    showMsg('anki-msg', 'Testing AnkiConnect…');
    const url = $('anki-url').value.trim();
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'version', version: 6 }),
      });
      const data = await resp.json();
      if (data.error) throw new Error(data.error);
      showMsg('anki-msg', `AnkiConnect OK — version ${data.result}`, 'success');
    } catch (err) {
      showMsg('anki-msg', 'AnkiConnect failed: ' + err.message, 'error');
    }
  });

  $('btn-pull-mastery').addEventListener('click', async () => {
    showMsg('anki-msg', 'Pull mastery: Open a Danish page, enable extension, then it will be available.');
  });

  $('btn-apply-tags').addEventListener('click', async () => {
    showMsg('anki-msg', 'Apply tags: Enable extension on a page first, then use this from the content context.');
  });

  $('btn-clear-selected').addEventListener('click', async () => {
    if (!confirm('Clear all selected vocabulary? This cannot be undone.')) return;
    await chrome.storage.local.remove('selected_vocab');
    showMsg('privacy-msg', 'Selected vocab cleared.', 'success');
  });

  $('btn-clear-oov').addEventListener('click', async () => {
    if (!confirm('Clear OOV vocab?')) return;
    await chrome.storage.local.remove('oov_vocab');
    showMsg('privacy-msg', 'OOV vocab cleared.', 'success');
  });

  $('btn-clear-actions').addEventListener('click', async () => {
    if (!confirm('Clear all web actions?')) return;
    await chrome.storage.local.remove('web_actions');
    showMsg('privacy-msg', 'Web actions cleared.', 'success');
  });

  $('btn-reset-all').addEventListener('click', async () => {
    if (!confirm('RESET ALL settings and data? This cannot be undone.')) return;
    await chrome.storage.local.clear();
    showMsg('privacy-msg', 'All data reset.', 'success');
    setTimeout(() => location.reload(), 1000);
  });
}

async function saveSettings() {
  const current = await chrome.storage.local.get('settings');
  const s = current.settings || {};
  s.googleAutoSync = $('toggle-auto-sync').checked;
  s.storePageTitle = $('toggle-page-title').checked;
  s.storePageUrlHash = $('toggle-page-domain').checked;
  s.storeContextSentence = $('toggle-context').checked;
  await chrome.storage.local.set({ settings: s });
}

async function getToken() {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve(token);
    });
  });
}

async function getSheetId() {
  const data = await chrome.storage.local.get('google_spreadsheet_id');
  const id = data.google_spreadsheet_id;
  if (!id) throw new Error('No spreadsheet ID configured');
  return id;
}

function showMsg(areaId, text, type = 'info') {
  const el = $(areaId);
  el.textContent = text;
  el.className = `msg-area msg-${type}`;
  el.style.display = '';
  if (type === 'success') setTimeout(() => { el.style.display = 'none'; }, 4000);
}

function fetchJson(url) {
  return fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
}

function storageGet(key) {
  return new Promise(r => chrome.storage.local.get(key, d => r(d[key])));
}

document.addEventListener('DOMContentLoaded', init);
