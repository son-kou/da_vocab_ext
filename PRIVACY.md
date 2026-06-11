# Privacy Policy — Danish Vocabulary Reader

**Extension:** Danish Vocabulary Reader  
**Version:** 0.1.0  
**Developer:** Personal use extension

---

## What data is collected

This extension stores the following data **locally on your device** using `chrome.storage.local`:

- **Selected vocabulary** (`selected_vocab`): Lemmas and meanings of words you mark as 未掌握 (need study). Contains Danish words and their Chinese/English meanings from the Basic Danish 8000 lexicon. Does not contain page content or personal text.
- **OOV vocabulary** (`oov_vocab`): Words you encounter that are not in the main lexicon, if you choose to save them.
- **Web actions** (`web_actions`): Records of mark/unmark events. By default, only the lemma, surface form, action type, and timestamp are stored. Page domain is stored only if you enable it in Options. Full page URL, page title, and context sentences are **off by default**.
- **Settings**: Your preferences (sync toggles, display options). No personal identifying information.
- **AnkiConnect mastery snapshot**: If you use Anki sync, a snapshot of your Anki card intervals and tags may be stored locally. This data comes from your own Anki collection on your local machine.

---

## What data is NOT collected

- The extension does **not** collect, transmit, or sell any data to third parties.
- The extension does **not** read the full text content of pages you visit.
- The extension does **not** store full sentences or context unless you explicitly enable "Store context sentence" in Options.
- The extension does **not** store the full URL of pages you visit unless you explicitly enable "Store page domain" in Options.
- The extension does **not** bundle or hardcode any API tokens or credentials.

---

## Google Sheets sync

Google Sheets sync is **entirely optional** and **disabled by default**.

- Sync only occurs when you explicitly click the Sync button in the popup or options page, or when you enable auto-sync in Options.
- OAuth authentication is handled by Chrome's built-in identity API (`chrome.identity.getAuthToken`). No raw access tokens are stored by the extension.
- Only word-level vocabulary data (lemmas, meanings, selected status) is written to your Google Sheet.
- The Google Sheet is created by you in your own Google account and is not shared with the extension developer.
- Do not enable "Store context sentence" if you are reading private or sensitive pages.

---

## AnkiConnect sync

AnkiConnect sync connects to a local server on your own machine (`http://127.0.0.1:8765`). No data leaves your machine through AnkiConnect. The extension only reads card state and writes tags — it does not modify scheduling or content.

---

## Data retention and deletion

You can delete all stored data at any time:

- In the extension's **Options → Privacy**: clear selected vocab, OOV vocab, web actions, or reset all settings.
- In Chrome: Settings → Privacy and Security → Site Settings → Extension Data.

---

## Changes to this policy

This extension is for personal use. If the privacy policy changes materially, the extension version will be updated.

---

*Last updated: 2026-06-11*
