/** What expert mode remembers between two drawings, and the few questions every part of it asks. */

import { S } from '../../state/session.js';

export const ui = {
  doc: '',                // the document this state is about
  view: 'sentence',       // the middle: one 'sentence', or the whole 'document'
  graph: null,            // {key, g, flags}: the shown sentence's graph, and where it is likely to need a look
  whole: null,            // {key, graphs}: every sentence's graph, for the whole-document view
  counts: null,           // {key, list}: how many such places each sentence has
  tools: null,            // {key, calls}: the shown sentence's tool calls, once asked for
  specs: null,            // {key, list}: the procedure's tools, as a person may call them
  asked: [],              // a person's own tool calls: {tool, args, result}, the latest first
  drawn: '',
  switching: false,
  // which folding parts are open (they stay as they are from sentence to sentence)
  open: { umr: true, graph: false, tools: false, docUmr: false, addRel: false },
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
