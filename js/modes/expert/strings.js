/** Expert mode's strings. */

import { addStrings } from '../../i18n/index.js';

addStrings({
  fxGraphHelp: '点概念、对着的字（写成 3-4，按上面一排字的编号）、属性的值或关系的标签就能改（回车保存；属性清空 = 删掉）；点框的其他地方，把它填进右边的对话框。',
  fxBadSpan: '对着的字写成「3-4」或「3」（上面一排字的编号），空着 = 不对着任何字。',
  fxProgress: '已看 {done} / {n} 句', fxSentence: '第 {n} 句', fxNoGraph: '这一句还没有图。',
  fxGenerating: '正在写第 {a}–{b} 句（共 {n} 句）', fxDoneOf: '已完成 {done}/{n} 句', fxElapsed: '已用 {t}', fxLeftMin: '大约还要 {n} 分钟', fxLeftSec: '大约还要 {n} 秒',
  fxAlmost: '比平时慢，快好了…', fxLooked: '查了 {n} 次资料', fxWhileWaiting: '前几句先出来：写好的句子左边会亮起来，可以先点进去改。估计的时间按这个浏览器里上次的速度算。', fxGenerateAll: '▶ 生成整篇',
  fxStartHelp: '这篇文档 {n} 句，还没有标注。点一下，「{model}」一次写出整篇的图、对齐和文档级标注，然后一句一句改。', fxGenerateFrom: '从这一句起继续生成', fxGenerateOne: '只生成这一句',
  fxNeedKey: '整篇生成要用「{model}」，还没有能用的 key。', fxOpenSettings: '去设置里填 key',
  fxRegen: '↻ 重新生成这句', fxRegenHint: '可以写一句提示（可不写）', fxNext: '确认，下一句', fxPrev: '上一句', fxAllDone: '每一句都看过了，可以导出。',
  fxUmr: 'UMR 文本', fxGraph: '图（点开看）', fxFlags: '这一句有 {n} 处值得先看',
  fxFlag: { doubt: '模型不确定', problem: '检查发现', unfinished: '还没展开', 'no-frame': 'PropBank 里没有这个义项', role: '框架里没有这个角色', 'no-aspect': '事件没有 aspect', unaligned: '没有对着任何字', 'no-time': '事件没有时间关系' }, fxDoc: '文档级关系',
  fxTools: '工具调用（{n}）', fxToolsNone: '这一句没有工具调用。', fxSimulated: '模拟',
  fxChat: '改图', fxChatHelp: '可以说这一句，也可以说全文', fxAsked: '看着第 {n} 句时说的',
  fxSay: '说哪里不对（回车发送）：可以只说这一句，也可以说全文里要统一改的，比如「共和党都标成 political-party」。点图里的节点可以把它填进来。',
  fxThinking: '在想…', fxNoChanges: '没有要改的。', fxApply: '应用 {n} 处', fxApplyDoc: '应用 {n} 处（{k} 句）', fxDiscard: '放弃',
  fxApplied: '已应用 {ok}/{n} 处。', fxDiscarded: '已放弃。', fxCannot: '做不了：{why}', fxJump: '去第 {n} 句看',
  fxExport: '导出 .umr',
}, {
  fxGraphHelp: "Click a concept, its words (as 3-4, the numbers of the tokens above), an attribute's value or a relation's label to change it (Enter keeps it; an attribute left empty goes); click elsewhere on a box to name it in the chat.",
  fxBadSpan: 'Write the words as “3-4” or “3” (the numbers of the tokens above); empty for none.',
  fxProgress: '{done} of {n} sentences checked', fxSentence: 'Sentence {n}', fxNoGraph: 'This sentence has no graph yet.',
  fxGenerating: 'Writing sentences {a}–{b} (of {n})', fxDoneOf: '{done} of {n} done', fxElapsed: '{t} so far', fxLeftMin: 'about {n} min left', fxLeftSec: 'about {n} s left',
  fxAlmost: 'slower than usual, nearly there …', fxLooked: '{n} look-ups', fxWhileWaiting: 'The first sentences come first: a sentence lights up on the left when it is written, and can be corrected at once. The estimate goes by the speed last measured in this browser.', fxGenerateAll: '▶ Generate the document',
  fxStartHelp: 'This document has {n} sentences and no annotation yet. One click, and “{model}” writes the whole document (graphs, alignment, document-level annotation); then you correct it sentence by sentence.', fxGenerateFrom: 'Go on generating from this sentence', fxGenerateOne: 'Generate this sentence only',
  fxNeedKey: 'The document is generated with “{model}”, and no key reaches it yet.', fxOpenSettings: 'Add a key in Settings',
  fxRegen: '↻ Generate this sentence again', fxRegenHint: 'A hint, if you like', fxNext: 'Right, next sentence', fxPrev: 'Previous', fxAllDone: 'Every sentence has been checked: ready to export.',
  fxUmr: 'UMR text', fxGraph: 'Drawing (open to see)', fxFlags: '{n} places of this sentence to look at first',
  fxFlag: { doubt: 'the model was unsure', problem: 'found by the check', unfinished: 'not expanded yet', 'no-frame': 'PropBank has no such sense', role: 'not a role of the frame', 'no-aspect': 'an event without aspect', unaligned: 'aligned to no word', 'no-time': 'an event with no temporal relation' }, fxDoc: 'Document-level relations',
  fxTools: 'Tool calls ({n})', fxToolsNone: 'No tool calls for this sentence.', fxSimulated: 'simulated',
  fxChat: 'Change the graph', fxChatHelp: 'about this sentence, or the whole document', fxAsked: 'said while looking at sentence {n}',
  fxSay: 'Say what is wrong (Enter sends): about this sentence only, or something to change all over the document, e.g. “every Republican Party is a political-party”. Click a node of the drawing to name it here.',
  fxThinking: 'Thinking …', fxNoChanges: 'Nothing to change.', fxApply: 'Apply {n}', fxApplyDoc: 'Apply {n} (in {k} sentences)', fxDiscard: 'Discard',
  fxApplied: '{ok} of {n} applied.', fxDiscarded: 'Discarded.', fxCannot: 'Cannot: {why}', fxJump: 'Look at sentence {n}',
  fxExport: 'Export .umr',
});
