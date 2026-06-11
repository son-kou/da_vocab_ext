# Danish Vocabulary Reader — Chrome Extension

A personal Danish hover/click dictionary and vocabulary capture extension powered by the **Basic Danish 8000** lexicon.

---

## What this extension does

- Wraps Danish words on any webpage with interactive spans
- **Single click** on a word → show / close meaning card (lemma, Chinese meaning, English meaning, POS, rank)
- **Alt + click** on a word → add/remove the word from **未掌握 (need study)**
- Meaning card has a **加入未掌握 / 移除未掌握** button (same action)
- Highlights all occurrences of a marked lemma in warm amber
- Handles inflected forms: `kommunens` → `kommune`, `beskrives` → `beskrive`, etc.
- OOV words (not in the 8000-word lexicon) shown with a dotted amber underline and `8000外` badge
- Selected vocabulary persists locally in Chrome storage
- Optional sync to a personal **Google Sheet** (no GitHub token needed)
- Optional **AnkiConnect** integration for mastery tags

---

## 1. Build vocabulary data

```bash
cd /Users/sungeng/Documents/da_vocab_ext
npm run build:data
```

This copies `vocab_index.json` and `vocab_detail.json` from the source Danish vocabulary project into `data/`.

Run once before loading the extension. Re-run after updating the source vocabulary project.

---

## 2. Load unpacked extension in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right toggle)
3. Click **Load unpacked**
4. Select the folder: `/Users/sungeng/Documents/da_vocab_ext`
5. The 🇩🇰 icon should appear in your toolbar

---

## 3. Using the extension

### Basic reading mode

1. Open any Danish webpage (e.g., `dr.dk`, `tv2.dk`, `wikipedia.org/wiki/Danmark`)
2. Click the **🇩🇰** extension icon in the toolbar
3. Click **Enable on this page**
4. Danish words will be lightly underlined
5. **Click** any word → meaning card appears (click same word again to close)
6. **Alt + Click** any word → marks as 未掌握 (need study), highlights all occurrences in amber
7. Press **Escape** to close the card

### Marking words for study

- Alt+Click on a word → toggles 未掌握 status
- Or: click to open card → click **加入未掌握** button
- Marked words are highlighted amber on the current page and all future pages
- Your marked words persist across browser restarts (Chrome local storage)

### Exporting vocabulary

In the popup, click **Export vocab JSON** to download a snapshot of your selected and OOV vocabulary.

---

## 4. Google Sheet sync (optional)

Google Sheets is used instead of GitHub to avoid needing a personal access token. OAuth is handled automatically by Chrome.

### Step 1 — Create the Google Sheet

1. Go to [sheets.google.com](https://sheets.google.com)
2. Create a new spreadsheet named: **Danish Vocabulary Extension Sync**
3. Create these sheet tabs (exact names):
   - `selected_vocab`
   - `oov_vocab`
   - `web_actions`
   - `mastery_snapshot`
   - `sync_meta`
4. Copy the **spreadsheet ID** from the URL:
   `https://docs.google.com/spreadsheets/d/**YOUR_SPREADSHEET_ID**/edit`

To get the correct column headers, run:
```bash
npm run sheet:templates
```
Then import each CSV from `exports/sheet_templates/` into the corresponding sheet tab.

### Step 2 — Google Cloud OAuth setup

> **Note:** If you only want local use (no sync), skip this entirely. The extension works fully offline.

1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Create a new project (e.g. `danish-vocab-ext`)
3. Enable **Google Sheets API** (APIs & Services → Enable APIs)
4. Go to **Credentials** → Create Credentials → **OAuth client ID**
5. Application type: **Chrome Extension**
6. Set the extension ID (find it on `chrome://extensions` after loading unpacked)
7. Copy the **client ID** (looks like `xxxx.apps.googleusercontent.com`)
8. Open `manifest.json` and replace `__GOOGLE_OAUTH_CLIENT_ID__` with your client ID:
   ```json
   "oauth2": {
     "client_id": "YOUR_CLIENT_ID.apps.googleusercontent.com",
     "scopes": ["https://www.googleapis.com/auth/spreadsheets"]
   }
   ```
9. Reload the unpacked extension in `chrome://extensions`

### Step 3 — Configure sync

1. Click the extension icon → **Options**
2. Paste your **Spreadsheet ID**
3. Click **Save Spreadsheet ID**
4. Click **Test Google Login** → authorize when prompted
5. Click **Test Sheet Read** to verify access
6. Use the **Sync** button in the popup to sync marked vocabulary

---

## 5. AnkiConnect integration (optional)

Requires [AnkiConnect](https://ankiweb.net/shared/info/2055492159) add-on installed in Anki.

1. Open Anki (must be running on your Mac)
2. In extension **Options → Anki Sync**:
   - URL: `http://127.0.0.1:8765` (default)
   - Click **Test Connection**
   - Click **Pull Mastery Snapshot** to import your Anki review state
   - Click **Apply Tags** to tag selected words in Anki with `chrome-extension-selected`

Rules:
- **Tag-only writes** — no scheduling changes are made
- Supported tags: `chrome-extension-selected`, `webapp-need-study`, `webapp-known`
- Works with decks containing "Danish", "Dansk", or "Basic Danish 8000"

---

## 6. Validation and packaging

```bash
# Validate extension structure
npm run validate

# Smoke test vocabulary data
npm run smoke:data

# Package as zip for distribution
npm run package
```

Zip output: `exports/chrome_extension/da_vocab_ext_v0.1.0_YYYYMMDD.zip`

---

## 7. Privacy

- **All vocabulary data is stored locally** in Chrome's local storage (`chrome.storage.local`)
- Google Sheet sync only runs when you explicitly click Sync (or enable auto-sync)
- OAuth is handled by Chrome — no raw tokens are stored or committed to this repo
- By default: page titles, URLs, and context sentences are **not stored**
- Configure in **Options → Privacy**
- See [PRIVACY.md](PRIVACY.md) for full details

---

## 8. Morphology

The extension uses conservative Danish morphology to resolve inflected forms:

| Surface | → Lemma |
|---------|---------|
| kommunens | kommune |
| kommunerne | kommune |
| medarbejdernes | medarbejder |
| beskrives | beskrive |
| alvorligt | alvorlig |
| psykiske | psykisk |

Only accepts a candidate lemma if it exists in the main 47,755-word index.

---

## 9. Chrome Web Store publishing checklist

> Only attempt after thorough manual testing as unpacked extension.

- [ ] Create a Chrome Web Store developer account ($5 one-time fee)
- [ ] Replace placeholder icons with real artwork (16, 48, 128 px PNG)
- [ ] Replace `__GOOGLE_OAUTH_CLIENT_ID__` with a real OAuth client ID
- [ ] Set the production extension ID in Google Cloud Console
- [ ] Prepare 1280×800 or 640×400 screenshots
- [ ] Write a detailed description for the store listing
- [ ] Prepare `PRIVACY.md` / privacy policy URL
- [ ] Run `npm run package` to create the zip
- [ ] Upload zip to Chrome Web Store Developer Dashboard
- [ ] Submit for review (1–7 day review time)

---

## Project structure

```
da_vocab_ext/
├── manifest.json           Manifest V3
├── src/
│   ├── background/service_worker.js   Injection orchestration
│   ├── content/content.js             Page interaction
│   ├── content/content.css            Word highlighting styles
│   ├── popup/                         Extension popup UI
│   ├── options/                       Options page
│   └── lib/
│       ├── vocabEngine.js             Core lookup engine
│       ├── tokenizer.js               Danish tokenizer
│       ├── morphology.js              Inflection fallback
│       ├── storage.js                 chrome.storage.local wrapper
│       ├── googleSheetsSync.js        Google Sheets OAuth sync
│       ├── ankiSync.js                AnkiConnect helper
│       ├── domScanner.js              DOM text processing
│       ├── card.js                    Meaning card component
│       └── logger.js                  Debug logger
├── data/
│   ├── vocab_index.json               47,755 Danish lemmas (built by build_data.py)
│   ├── vocab_detail.json              Example sentences & usage notes
│   ├── extra_vocab.json               User-added vocabulary
│   ├── oov_ignore.json                Words to skip (abbreviations, etc.)
│   └── build_meta.json                Build timestamp and counts
├── icons/                             Extension icons
├── user_data/                         Synced vocabulary (committed, no private text)
├── scripts/                           Build and packaging scripts
└── exports/                           Packaged zip and sheet templates
```

---

## Debug

In Chrome DevTools console on any page where the extension is enabled:

```js
// Test word resolution
await DanishVocabReader.debugResolveWord("kommunens")
// → { surface: "kommunens", lemma: "kommune", source: "main-morphology", ... }
```
