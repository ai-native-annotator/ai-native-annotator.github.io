/** What expert mode remembers between two drawings, and the few questions every part of it asks. */

import { S } from '../../state/session.js';

/** The chat's skill (registry user_panel): it is given the whole document, and which sentence is on screen. */
export const CHANGE = 'global_change';

export const ui = {
  doc: '',                // the document this state is about
  view: 'sentence',       // the middle: one 'sentence', or the whole 'document'
  log: [],                // the chat: {who: 'me', text, quote, item} | {who: 'ai', answer, proposal, noted} | {who: 'note', text}
  proposal: null,         // the one being decided: {name, item, summary, changes, picked, results, tools}
  thinking: false,
  graph: null,            // {key, g, flags}: the shown sentence's graph, and where it is likely to need a look
  whole: null,            // {key, graphs}: every sentence's graph, for the whole-document view
  counts: null,           // {key, list}: how many such places each sentence has
  previewed: '',          // what the preview on screen was made from
  tools: null,            // {key, calls}: the shown sentence's tool calls, once asked for
  specs: null,            // {key, list}: the procedure's tools, as a person may call them
  asked: [],              // a person's own tool calls: {tool, args, result}, the latest first
  drawn: '',
  switching: false,
  // which folding parts are open (they stay as they are from sentence to sentence)
  open: { umr: true, graph: false, tools: false, docUmr: false, addRel: false, notes: false, vars: true },
};

export const docKey = () => `${S.skillset}|${S.doc}`;
export const total = () => S.desc?.doc?.sents?.length || 0;
export const hasGraph = (i) => (S.items[i]?.status || 'new') !== 'new';

/** A folding part that stays as it was left: open or closed. */
export function remember(details, name) {
  details.open = Boolean(ui.open[name]);
  details.addEventListener('toggle', () => { ui.open[name] = details.open; });
  return details;
}
