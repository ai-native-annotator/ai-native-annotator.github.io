/** The strings of the document-level relations (relations.js). */

import { addStrings } from '../i18n/index.js';

addStrings({
  fxAddRel: '＋ 加一条关系', fxAdd: '加上', fxDelete: '删掉', fxOtherSent: '句{n}', fxPick: '（选一个）',
  fxGroup: { temporal: '时间', modal: '情态', coref: '共指' },
  fxConst: { author: '作者', 'document-creation-time': '文档创建时间', root: 'root', 'null-conceiver': '无 conceiver' },
  fxDocNone: '这一句还没有文档级关系。',
  fxFromEvent: '来自事件的 modstr（在图里改）',
}, {
  fxAddRel: '+ Add a relation', fxAdd: 'Add', fxDelete: 'Delete', fxOtherSent: 'snt {n}', fxPick: '(pick one)',
  fxGroup: { temporal: 'temporal', modal: 'modal', coref: 'coref' },
  fxConst: { author: 'author', 'document-creation-time': 'document creation time', root: 'root', 'null-conceiver': 'null conceiver' },
  fxDocNone: 'This sentence has no document-level relations yet.',
  fxFromEvent: "from the event's modstr (change it in the graph)",
});
