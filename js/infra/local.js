/**
 * What this page keeps in the browser, and localStorage as JSON.
 *
 * Small things are in localStorage (KEYS: every key the page uses is listed here, and nowhere
 * else). localStorage holds about 5 MB in all, so what grows is in IndexedDB instead (db.js): the
 * work on each document, the documents imported, every version of an edited skill file, the
 * annotations being moderated.
 *
 * Storage can be full or blocked: a read then gives the fallback, a write false.
 */

export const KEYS = {
  secrets: 'annotator_secrets',                 // {apiKeys: {openrouter, anthropic, openai, typesafe}, github}
  settings: 'skillparse_settings_v4',           // which model each role runs, how each maker is reached (models/settings.js)
  lang: 'skillparse_lang',                      // 'zh' | 'en': the page's own language (plain text, not JSON)
  mode: 'skillparse_mode',                      // raw, expert, apprentice or moderate (state/modes.js)
  last: 'skillparse_last',                      // {skillset, doc}: what was open, for the next visit
  folded: 'skillparse_folded',                  // the panes folded away (components/layout.js)
  time: 'skillparse_time',                      // time spent per document, wave and sentence (components/timer.js)
  reviewed: 'skillparse_reviewed',              // the sentences looked at in expert mode, per document
  notes: 'skillparse_notes',                    // the questions noted in expert mode (by the assistant or by hand), per document
  generateRate: 'skillparse_generate_rate',     // seconds a model takes per generated sentence, as measured here
  lastError: 'skillparse_last_error',           // the last whole-document generation that failed, to look at afterwards
  githubDocs: 'skillparse_github_docs',         // which repository file each document came from (services/github.js)
  githubLast: 'skillparse_github_last',         // the repository last used, to fill the form in
  // sessionStorage 'skillparse_boot_retry': how often the page reloaded itself to start (boot-check.js)
};

/** Where earlier versions of the page kept what is now in IndexedDB (db.js moves it over once). */
export const OLD_KEYS = { files: 'skillparse_files:', moderation: 'skillparse_moderation' };

export function readJson(key, fallback = {}) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
