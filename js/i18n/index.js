/**
 * Interface strings, Chinese and English. t(key, {var}) fills {var}.
 *
 *   zh.js, en.js                  the page's own: toolbar, dialogs, the Raw mode
 *   modes/<mode>/strings.js, ...  a view's own, added when the view is loaded (addStrings)
 *
 * Both languages have the same keys (test/strings.test.mjs).
 */

import { KEYS } from '../infra/local.js';
import zh from './zh.js';
import en from './en.js';

const ZH = { ...zh };
const EN = { ...en };

let lang = null;
try { lang = localStorage.getItem(KEYS.lang); } catch { /* storage blocked */ }
if (lang !== 'zh' && lang !== 'en') lang = (navigator.language || 'zh').toLowerCase().startsWith('en') ? 'en' : 'zh';

export function getLang() {
  return lang;
}

export function setLang(next) {
  lang = next;
  try { localStorage.setItem(KEYS.lang, next); } catch { /* fine */ }
  document.documentElement.lang = next === 'zh' ? 'zh' : 'en';
}

/** More strings, from the module that uses them (a mode's view). */
export function addStrings(zh, en) {
  Object.assign(ZH, zh);
  Object.assign(EN, en);
}

export function t(key, vars = {}) {
  const dict = lang === 'zh' ? ZH : EN;
  let s = key.split('.').reduce((o, k) => (o ? o[k] : undefined), dict);
  if (s === undefined) s = key.split('.').reduce((o, k) => (o ? o[k] : undefined), EN) ?? key;
  return String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

/** Both dictionaries as they are now, for the test that holds them to the same keys. */
/** t(key), or `fallback` when the page has no such string (a label that came from the data). */
export function tOr(key, fallback, vars = {}) {
  const text = t(key, vars);
  return text === key ? fallback : text;
}

export function dictionaries() {
  return { zh: ZH, en: EN };
}

export function applyStatic() {
  const root = document;
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
}
