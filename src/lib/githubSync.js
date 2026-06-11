// GitHub sync via Contents API
(function() {

  const USER_DATA_PATHS = {
    selected: 'user_data/selected_vocab.json',
    oov: 'user_data/oov_vocab.json',
    actions: 'user_data/web_actions.json',
    meta: 'user_data/sync_meta.json',
  };

  async function getConfig() {
    const data = await chrome.storage.local.get(['github_owner', 'github_repo', 'github_branch', 'github_token']);
    return {
      owner: data.github_owner || 'son-kou',
      repo: data.github_repo || 'da_vocab_ext',
      branch: data.github_branch || 'main',
      token: data.github_token || null,
    };
  }

  function apiUrl(owner, repo, path) {
    return `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  }

  async function getFile(owner, repo, branch, path, token) {
    const url = apiUrl(owner, repo, path) + `?ref=${branch}`;
    const resp = await fetch(url, {
      headers: {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github.v3+json',
      },
    });
    if (resp.status === 404) return null;
    if (!resp.ok) throw new Error(`GitHub GET ${path} failed: ${resp.status}`);
    return resp.json();
  }

  async function putFile(owner, repo, branch, path, content, sha, token) {
    const url = apiUrl(owner, repo, path);
    const body = {
      message: `sync: update ${path}`,
      content: btoa(unescape(encodeURIComponent(content))),
      branch,
    };
    if (sha) body.sha = sha;

    const resp = await fetch(url, {
      method: 'PUT',
      headers: {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github.v3+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(`GitHub PUT ${path} failed: ${resp.status} ${err.message || ''}`);
    }
    return resp.json();
  }

  async function syncFile(owner, repo, branch, path, localData, mergeStrategy, token) {
    const existing = await getFile(owner, repo, branch, path, token);
    let merged = localData;
    let sha = null;

    if (existing) {
      sha = existing.sha;
      try {
        const remote = JSON.parse(decodeURIComponent(escape(atob(existing.content.replace(/\n/g, '')))));
        merged = mergeStrategy(remote, localData);
      } catch (e) {
        window.DVRLogger && window.DVRLogger.warn('Failed to parse remote file, using local:', path);
      }
    }

    const json = JSON.stringify(merged, null, 2);
    try {
      await putFile(owner, repo, branch, path, json, sha, token);
      return merged;
    } catch (err) {
      // Retry once on SHA conflict (409)
      if (err.message.includes('409') || err.message.includes('conflict')) {
        const refetch = await getFile(owner, repo, branch, path, token);
        const newSha = refetch ? refetch.sha : null;
        await putFile(owner, repo, branch, path, json, newSha, token);
        return merged;
      }
      throw err;
    }
  }

  function mergeVocab(remote, local) {
    // Never delete remote words, merge local into remote
    const merged = Object.assign({}, remote);
    for (const [key, val] of Object.entries(local)) {
      if (!merged[key]) {
        merged[key] = val;
      } else {
        merged[key] = Object.assign({}, merged[key], val, { updatedAt: val.updatedAt });
      }
    }
    return merged;
  }

  function mergeActions(remote, local) {
    const seen = new Set((remote || []).map(a => a.id));
    const all = [...(remote || [])];
    for (const a of (local || [])) {
      if (!seen.has(a.id)) { all.push(a); seen.add(a.id); }
    }
    all.sort((a, b) => a.timestamp < b.timestamp ? -1 : 1);
    return all.slice(-5000);
  }

  async function testConnection() {
    const cfg = await getConfig();
    if (!cfg.token) throw new Error('No GitHub token set');
    const url = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}`;
    const resp = await fetch(url, {
      headers: { 'Authorization': `token ${cfg.token}`, 'Accept': 'application/vnd.github.v3+json' },
    });
    if (!resp.ok) throw new Error(`Cannot reach repo: ${resp.status}`);
    const data = await resp.json();
    return { ok: true, repo: data.full_name };
  }

  async function syncAll() {
    const cfg = await getConfig();
    if (!cfg.token) throw new Error('No GitHub token configured');

    const [selectedVocab, oovVocab, webActions] = await Promise.all([
      window.DVRStorage.getSelectedVocab(),
      window.DVRStorage.getOovVocab(),
      window.DVRStorage.getWebActions(),
    ]);

    const [mergedSelected, mergedOov, mergedActions] = await Promise.all([
      syncFile(cfg.owner, cfg.repo, cfg.branch, USER_DATA_PATHS.selected, selectedVocab, mergeVocab, cfg.token),
      syncFile(cfg.owner, cfg.repo, cfg.branch, USER_DATA_PATHS.oov, oovVocab, mergeVocab, cfg.token),
      syncFile(cfg.owner, cfg.repo, cfg.branch, USER_DATA_PATHS.actions, webActions, mergeActions, cfg.token),
    ]);

    // Update local with merged data
    await Promise.all([
      window.DVRStorage.saveSelectedVocab(mergedSelected),
      window.DVRStorage.saveOovVocab(mergedOov),
      chrome.storage.local.set({ [window.DVRStorage.KEYS.WEB_ACTIONS]: mergedActions }),
    ]);

    // Write sync meta
    const meta = { syncedAt: new Date().toISOString(), counts: {
      selected: Object.keys(mergedSelected).length,
      oov: Object.keys(mergedOov).length,
      actions: mergedActions.length,
    }};
    await syncFile(cfg.owner, cfg.repo, cfg.branch, USER_DATA_PATHS.meta, meta, (r, l) => l, cfg.token);

    return { ok: true, meta };
  }

  window.DVRGitHubSync = { testConnection, syncAll };
})();
