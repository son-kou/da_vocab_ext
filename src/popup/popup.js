// Popup script for Danish Vocabulary Reader
'use strict';

const $ = id => document.getElementById(id);

async function init() {
  // Get current tab status
  const status = await sendBg({ type: 'GET_TAB_STATUS' });
  renderStatus(status);

  // Load settings
  const settings = await storageGet(['settings']);
  const s = settings.settings || {};
  $('toggle-oov').checked = s.showOov !== false;
  $('toggle-mastered').checked = !!s.showMastered;

  // Listen for stats updates from content script
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'DVR_STATS_UPDATE') updateStats(msg.stats);
  });

  // Try to get stats from content script
  if (status.enabled) {
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (!tab) return;
      chrome.tabs.sendMessage(tab.id, { type: 'DVR_GET_STATS' }, (stats) => {
        if (stats) updateStats(stats);
      });
    });
  }

  // Wire buttons
  $('btn-enable').addEventListener('click', handleEnable);
  $('btn-disable').addEventListener('click', handleDisable);
  $('btn-rescan').addEventListener('click', handleRescan);
  $('btn-export').addEventListener('click', handleExport);
  $('btn-sync-google').addEventListener('click', handleGoogleSync);
  $('btn-test-anki').addEventListener('click', handleTestAnki);
  $('link-options').addEventListener('click', (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
  $('toggle-oov').addEventListener('change', handleSettingsChange);
  $('toggle-mastered').addEventListener('change', handleSettingsChange);
}

function renderStatus(status) {
  const badge = $('status-badge');
  const pageVal = $('page-status-val');
  const btnEnable = $('btn-enable');
  const btnDisable = $('btn-disable');
  const btnRescan = $('btn-rescan');
  const statsSection = $('stats-section');

  if (!status.ok) {
    pageVal.textContent = 'Unknown';
    badge.textContent = 'OFF';
    badge.className = 'badge badge-off';
    return;
  }

  if (!status.supported) {
    pageVal.textContent = 'Not supported';
    badge.textContent = 'N/A';
    badge.className = 'badge badge-na';
    btnEnable.disabled = true;
    btnEnable.textContent = 'Not supported on this page';
    return;
  }

  pageVal.textContent = 'Supported';

  if (status.enabled) {
    badge.textContent = 'ON';
    badge.className = 'badge badge-on';
    btnEnable.style.display = 'none';
    btnDisable.style.display = '';
    btnRescan.style.display = '';
    statsSection.style.display = '';
  } else {
    badge.textContent = 'OFF';
    badge.className = 'badge badge-off';
    btnEnable.style.display = '';
    btnDisable.style.display = 'none';
    btnRescan.style.display = 'none';
    statsSection.style.display = 'none';
  }
}

function updateStats(stats) {
  if (!stats) return;
  $('stat-words').textContent = stats.totalWords || 0;
  $('stat-lemmas').textContent = stats.uniqueLemmas || 0;
  $('stat-selected').textContent = stats.selectedOnPage || 0;
  $('stat-oov').textContent = stats.oovOnPage || 0;
  $('stats-section').style.display = '';
}

async function handleEnable() {
  showMsg('Enabling…');
  const result = await sendBg({ type: 'ENABLE_ON_PAGE' });
  if (result.ok) {
    showMsg('Reading mode enabled!', 'success');
    const status = await sendBg({ type: 'GET_TAB_STATUS' });
    renderStatus(status);
  } else {
    showMsg('Error: ' + (result.error || 'Unknown error'), 'error');
  }
}

async function handleDisable() {
  await sendBg({ type: 'DISABLE_ON_PAGE' });
  showMsg('Disabled.', 'info');
  const status = await sendBg({ type: 'GET_TAB_STATUS' });
  renderStatus(status);
}

async function handleRescan() {
  showMsg('Rescanning…');
  await sendBg({ type: 'RESCAN_PAGE' });
  showMsg('Rescan complete.', 'success');
}

async function handleExport() {
  const data = await storageGet(['selected_vocab', 'oov_vocab']);
  const json = JSON.stringify({
    selected_vocab: data.selected_vocab || {},
    oov_vocab: data.oov_vocab || {},
    exportedAt: new Date().toISOString(),
  }, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `danish_vocab_${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showMsg('Exported!', 'success');
}

async function handleGoogleSync() {
  showMsg('Syncing to Google Sheet…');
  // The sync logic runs in the content/background context; call via messaging
  chrome.tabs.query({ active: true, currentWindow: true }, async ([tab]) => {
    if (!tab) { showMsg('No active tab', 'error'); return; }
    try {
      // Execute sync in tab context (where googleSheetsSync.js is available)
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          if (!window.DVRGoogleSheetsSync) return { ok: false, error: 'Extension not enabled on this page. Enable it first.' };
          return window.DVRGoogleSheetsSync.syncAllWithGoogleSheet();
        },
      });
      const result = results && results[0] && results[0].result;
      if (result && result.ok) {
        showMsg(`Synced! ${result.selected} words, ${result.newActions} new actions.`, 'success');
      } else {
        showMsg((result && result.error) || 'Sync failed', 'error');
      }
    } catch (err) {
      showMsg(err.message, 'error');
    }
  });
}

async function handleTestAnki() {
  showMsg('Testing AnkiConnect…');
  chrome.tabs.query({ active: true, currentWindow: true }, async ([tab]) => {
    if (!tab) { showMsg('No active tab', 'error'); return; }
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          if (!window.DVRAnkiSync) return { ok: false, error: 'Extension not enabled on page first.' };
          return window.DVRAnkiSync.testConnection();
        },
      });
      const result = results && results[0] && results[0].result;
      if (result && result.ok) {
        showMsg(`AnkiConnect OK — version ${result.version}`, 'success');
      } else {
        showMsg((result && result.error) || 'Cannot connect to Anki', 'error');
      }
    } catch (err) {
      showMsg(err.message, 'error');
    }
  });
}

async function handleSettingsChange() {
  const data = await storageGet(['settings']);
  const current = data.settings || {};
  current.showOov = $('toggle-oov').checked;
  current.showMastered = $('toggle-mastered').checked;
  await chrome.storage.local.set({ settings: current });
}

function showMsg(text, type = 'info') {
  const area = $('message-area');
  area.textContent = text;
  area.className = `popup-message popup-message-${type}`;
  area.style.display = '';
  if (type === 'success' || type === 'info') {
    setTimeout(() => { area.style.display = 'none'; }, 3000);
  }
}

function sendBg(msg) {
  return new Promise(resolve => chrome.runtime.sendMessage(msg, resolve));
}

function storageGet(keys) {
  return new Promise(resolve => chrome.storage.local.get(keys, resolve));
}

document.addEventListener('DOMContentLoaded', init);
