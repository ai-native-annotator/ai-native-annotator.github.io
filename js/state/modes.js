/**
 * The ways to work on a document. They are views of the same steps and the same export,
 * and can be switched at any time:
 *
 *   manual      modes/raw, the four panes: every wave, step, skill file and window by hand (the default)
 *   expert      modes/expert: the whole document generated, then corrected sentence by sentence
 *   apprentice  modes/apprentice: one step at a time, each explained, wave after wave
 *   moderate    modes/moderate: several annotators' pull requests compared, one version merged
 *
 * The mode is kept in this browser, and `?mode=expert` in the address opens one.
 */

import { S, render } from './session.js';
import { KEYS, readJson, writeJson } from '../infra/local.js';

const MODES = ['manual', 'expert', 'apprentice', 'moderate'];

export function setMode(mode) {
  S.mode = MODES.includes(mode) ? mode : 'manual';
  writeJson(KEYS.mode, S.mode);
  document.body.dataset.mode = S.mode;
  document.querySelectorAll('#mode-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === S.mode)));
  render();
}

/** The mode asked for in the address, else the one used last; the switch in the toolbar. */
export function setupModes() {
  document.querySelectorAll('#mode-switch button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  setMode(new URLSearchParams(location.search).get('mode') || readJson(KEYS.mode, 'manual'));
}

/** Whether a key press is the page's to act on: not typed into a field, no dialog open, nothing running. */
export function freeKey(e) {
  if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return false;
  if (!S.desc || !document.getElementById('modal').hidden) return false;
  const el = e.target instanceof Element ? e.target : null;
  return !el?.closest('input, textarea, select, button, a, summary, [contenteditable]:not([contenteditable="false"])');
}
