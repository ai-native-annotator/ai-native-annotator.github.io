/**
 * The skills of the right pane (the registry's user_panel): run on a sentence, or on the whole
 * document, with the person's comment. The bridge builds the prompt and runs the tools
 * (bridge/panel.py); the changes a person picks are applied by the entry's review skill.
 */

import { py } from '../infra/py.js';
import { llm, settings, modelFor } from '../services/models/index.js';
import { getLang, t } from '../i18n/index.js';
import { S, changed, refresh, status } from './session.js';
import { guarded, withSlot } from './runner.js';

/** A user_panel entry's title in the page's language ({zh, en} in the registry, or one string). */
export function panelTitle(e) {
  const tt = e?.title;
  if (tt && typeof tt === 'object') return tt[getLang()] || tt.zh || tt.en || e.name;
  return tt || e?.name || '';
}

/** The skill a graph is changed with, by hand and in the chat (registry user_panel): it is given the whole document. */
export const CHANGE = 'global_change';

export const panelKey = (i = S.item) => `${S.skillset}|${S.doc}|${i}`;

/**
 * Run a model skill of the right pane on sentence i with the person's comment: the bridge builds
 * its prompt from the registry entry's input; its tools (call_skill among them) go back to the
 * bridge. Returns the bridge's result ({output, preview, prompt, tool_calls}).
 */
export async function runPanel(name, i, comment = '') {
  return guarded(async (signal) => {
    const r = await askPanel(name, i, signal, { comment });
    status('');
    return r;
  });
}

/** One user_panel model skill, asked to the end (its tools and one retry included). */
export async function askPanel(name, i, signal, { comment = '', upto, onTool } = {}) {
  let r = await py('panel_start', { name, i, comment, ...(upto === undefined ? {} : { upto }) });
  while (r.need === 'llm') {
    const role = settings().roles[r.role] ? r.role : 'haiku';
    const model = modelFor(role);
    const what = upto === undefined || upto === i ? `#${i + 1}` : `#${i + 1}–${upto + 1}`;
    status(t('running', { what: `${what} ${name} · ${model}${r.retry ? ' · retry' : ''}` }));
    const out = await withSlot(() => llm({
      role, system: r.system, instructions: r.instructions, input: r.input, tools: r.tools || [],
      schema: r.schema, signal, callTool: (tool, args) => { onTool?.(tool); return py('panel_tool', { name, i, tool, args }); },
    }));
    r = await py('panel_complete', { name, i, output: out, model });
  }
  return r;
}

/** The changes a person picked, applied by the entry's review skill (apply_change); the steps follow. */
export async function applyPanel(name, i, changes) {
  const r = await py('apply_changes', { name, i, changes });
  changed();
  if (S.preview?.key === panelKey(i)) S.preview = null;
  await refresh();
  return r;
}
