/** The strings of the document-level relations (relations.js). */

import { addStrings } from '../i18n/index.js';

addStrings({
  fxAddRel: '＋ 加一条关系', fxAdd: '加上', fxDelete: '删掉', fxOtherSent: '句{n}', fxPick: '（选一个）',
  fxGroup: { temporal: '时间', modal: '情态', coref: '共指' },
  fxConst: { author: '作者', 'document-creation-time': '文档创建时间', root: 'root', 'null-conceiver': '无 conceiver' },
  fxDocNone: '这一句还没有文档级关系。',
  fxFromEvent: '事件的情态强度：改这里就是改这个事件的 modstr 属性',
  fxGoSent: '去看第 {n} 句', fxPickSent: '（哪一句）', fxAConstant: '常量', fxGroupNone: '还没有。',
  fxNeedEnds: '两端都要选。', fxNeedNode: '两端至少有一端是句子里的节点。',
  fxAddDocHelp: '两端可以在菜单里选，也可以直接点上面文章里的词：点到的词填进正在选的那一端。关系记在靠后的那一句上。',
}, {
  fxAddRel: '+ Add a relation', fxAdd: 'Add', fxDelete: 'Delete', fxOtherSent: 'snt {n}', fxPick: '(pick one)',
  fxGroup: { temporal: 'temporal', modal: 'modal', coref: 'coref' },
  fxConst: { author: 'author', 'document-creation-time': 'document creation time', root: 'root', 'null-conceiver': 'null conceiver' },
  fxDocNone: 'This sentence has no document-level relations yet.',
  fxFromEvent: 'the event’s modal strength: changing it here changes the event’s modstr attribute',
  fxGoSent: 'Go to sentence {n}', fxPickSent: '(which sentence)', fxAConstant: 'a constant', fxGroupNone: 'None yet.',
  fxNeedEnds: 'Pick both ends.', fxNeedNode: 'At least one end must be a node of a sentence.',
  fxAddDocHelp: 'Pick the two ends in the menus, or click their words in the text above: a clicked word goes to the end being picked. The relation is kept with the later of its two sentences.',
});
