/**
 * Expert mode: the questions noted while a document is checked, to take to whoever decides.
 *
 * A note is {id, at, sentence (0: the whole document), about, note, by: 'assistant' | 'me'}. The
 * assistant notes what it is asked to note and what the specification leaves open (the chat
 * skill's `notes`); a person notes a selected part of the text or of the UMR with a comment of
 * their own. They are kept in this browser, per document, and exported as Markdown.
 */

import { h, download, toast } from '../../infra/dom.js';
import { KEYS, readJson, writeJson } from '../../infra/local.js';
import { S } from '../../state/session.js';
import { t } from '../../i18n/index.js';
import { docKey } from './state.js';

export const notesOf = () => readJson(KEYS.notes)[docKey()] || [];

function keep(list) {
  const all = readJson(KEYS.notes);
  all[docKey()] = list;
  writeJson(KEYS.notes, all);
}

/** Notes added (the assistant's come as it wrote them: {sentence, about, note}); returns how many were kept. */
export function addNotes(list, by) {
  const now = Date.now();
  const fresh = (list || []).filter((n) => n && String(n.note || '').trim()).map((n, k) => ({
    id: `${now}-${k}`, at: now, by,
    sentence: Number.isInteger(Number(n.sentence)) ? Number(n.sentence) : 0,
    about: String(n.about || '').trim().slice(0, 300), note: String(n.note).trim(),
  }));
  if (fresh.length) keep([...notesOf(), ...fresh]);
  return fresh.length;
}

export function removeNote(id) {
  keep(notesOf().filter((n) => n.id !== id));
}

/** The notes as a Markdown file: by sentence, each with the sentence's text. */
export function notesMarkdown() {
  const sents = S.desc?.doc?.sents || [];
  const list = [...notesOf()].sort((a, b) => a.sentence - b.sentence || a.at - b.at);
  const out = [`# Questions noted: ${S.doc}`, '', `${list.length} notes, exported ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC.`];
  let at = null;
  for (const n of list) {
    if (n.sentence !== at) {
      at = n.sentence;
      out.push('', at ? `## Sentence ${at}` : '## The whole document', '');
      if (at && sents[at - 1]) out.push(`> ${sents[at - 1].text}`, '');
    }
    out.push(`- ${n.about ? `**${n.about.replace(/\s+/g, ' ')}**: ` : ''}${n.note.replace(/\s*\n\s*/g, ' ')} _(${n.by === 'me' ? 'annotator' : 'assistant'}, ${new Date(n.at).toISOString().slice(0, 10)})_`);
  }
  return `${out.join('\n')}\n`;
}

export function exportNotes() {
  if (!notesOf().length) { toast(t('fxNotesNone'), 4000); return; }
  download(`${String(S.doc).replace(/\.[^.]+$/, '')}.questions.md`, notesMarkdown(), 'text/markdown;charset=utf-8');
}

/** The notes, listed: each goes to its sentence, and can be removed; `changed()` after one was. */
export function notesList({ go, changed }) {
  const list = [...notesOf()].sort((a, b) => a.sentence - b.sentence || a.at - b.at);
  if (!list.length) return h('div', { class: 'note', text: t('fxNotesNone') });
  return h('ul', { class: 'fx-notes-list' }, list.map((n) => h('li', { class: `fx-note-item ${n.by}` },
    n.sentence ? h('button', { class: 'btn sm link fx-jump', title: t('fxJump', { n: n.sentence }), text: t('fxOtherSent', { n: n.sentence }), onclick: () => go(n.sentence - 1) })
      : h('span', { class: 'note', text: t('fxNoteDoc') }),
    h('span', { class: 'fx-note-by', text: t(n.by === 'me' ? 'fxNoteMine' : 'fxNoteAi') }),
    n.about ? h('span', { class: 'fx-note-about', text: n.about }) : null,
    h('span', { class: 'fx-note-text', text: n.note }),
    h('button', { class: 'btn sm ghost fx-note-del', title: t('fxDelete'), text: '✕', onclick: () => { removeNote(n.id); changed(); } }))));
}
