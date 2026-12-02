/** Moderate mode's strings. */

import { addStrings } from '../../i18n/index.js';

addStrings({
  modeModerate: '审定',
  moSetupTitle: '审定：把几位标注者的 pull request 合成一个版本',
  moSetupDesc: '每位标注者在自己的分支上标同一个文件（用「GitHub ▾ → 提交我的标注」提交到各自的分支，或直接把 .umr 放在分支上）。填仓库，可以再填文件名关键词；这里把各个分支上的同名文件找出来，按文件列出；勾选其中几份，取下来逐句比较：一致的句子直接采用，不一致的由你决定用谁的，或者自己改；最后把定下来的版本合并进默认分支。',
  moFind: '找标注', moNone: '没有找到标注：没有打开的标注 pull request，也没有哪个分支上有和默认分支不一样的 .umr 文件。', moStart: '审定这个文件（{n} 份）', moRepo: '仓库（owner/name，要写全）', moKeyword: '文件名（可不填；填了就按关键词找）', moBranch: '分支 {name}', moCopies: '{n} 个分支上有标注', moSearching: '正在找标注…', moNeedTwo: '至少要两份标注才能比较。',
  moFetching: '正在取 {name} 的标注…', moComparing: '正在比较…', moTaking: '一致的句子直接采用：{k}/{n}', moNoFile: '{name} 那里没有 {path}',
  moProgress: '已定 {done}/{n} 句', moMerge: '合并进 {base}…', moAgreement: '一致性（AnCast++，{n} 句）', moPair: '比较', moSent: '句级图', moModal: '情态', moTemporal: '时间', moCoref: '共指', moComp: '综合', moSame: '完全一致的句子', moSentF: '这一句的 AnCast F', moAncast: 'AnCast++（Sun & Xue 2024）的 F：句级图是带标签关系的 F；情态、时间、共指按文档算；综合是四项合在一起。',
  moSentence: '第 {n} 句', moAllSame: '几份标注完全一致，已直接采用。', moDiffer: '这一句的 AnCast F：{f}（概念 {c}）', moNoGraph: '有一份标注这一句没有图。',
  moUse: '用这一份', moUsed: '✓ 现在用的是这一份', moOpenPr: 'pull request #{n}', moDocLevel: '文档级标注',
  moDifferences: '差别（{n} 处）', moNoDifferences: '按三元组比，这两份没有差别。', moOnlyA: '只有 {a} 有', moNothing: '（没有）',
  moKind: { node: '节点', concept: '概念', attribute: '属性', alignment: '对齐', role: '关系标签', relation: '关系', top: '根', document: '文档级关系', 'document-label': '文档级关系的标签', unreadable: '读不了' },
  moAsk: '让模型讲讲这些差别', moAskAll: '让模型把有差别的 {n} 句都过一遍', moAsking: '模型正在看第 {n} 句…', moModel: '模型的看法', moPrefer: { A: '倾向 {a}', B: '倾向 {b}', either: '两种都可以', neither: '两边都不对' },
  moResult: '合并版本里这一句', moFrom: '取自 {who}', moEdited: '取自 {who}，之后手动改过', moUndecided: '还没定：选一份，或者选一份之后再改。', moEdit: '✎ 自己改（到专家模式改这一句）', moBack: '改完回到「审定」。',
  moPrev: '上一句', moNext: '下一句没定的', moDropped: '有 {n} 条跨句的文档级关系对不上另一句现在用的标注，没有带过来：{list}',
  moMergeTitle: '合并进 {base}', moMergeDesc: '定下来的版本会写到一个新分支 adjudicate/…，开一个 pull request（写明比较了哪几份、一致性、每句取自谁），然后合并进 {base}。',
  moMergeLeft: '还有 {n} 句没定（第 {list} 句）：这些句子在合并版本里是空的。', moCloseOthers: '合并后关闭各位标注者的 pull request（留一条说明）', moMergeGo: '合并', moMergeTitleLabel: 'pull request 的标题',
  moMerged: '已合并：pull request #{n}', moNotMerged: '已开 pull request #{n}，但没能合并（{e}）：请在 GitHub 上合并。', moLeave: '换一个文件',
}, {
  modeModerate: 'Moderate',
  moSetupTitle: 'Moderate: several annotators\' pull requests made into one version',
  moSetupDesc: 'Each annotator annotates the same file on a branch of their own (submitted to it with “GitHub ▾ → Submit my annotation”, or the .umr simply kept on the branch). Give the repository, and a keyword of the file name if you like: the same file on the different branches is found and listed by file; tick some of them, and they are fetched and compared sentence by sentence: sentences everybody agrees on are taken as they are; for the others you decide whose to use, or change it yourself; then the version you decided on is merged into the base branch.',
  moFind: 'Find annotations', moNone: 'No annotation found: no open annotation pull request, and no branch with a .umr file that differs from the default branch\'s.', moStart: 'Moderate this file ({n} annotations)', moRepo: 'Repository (owner/name, in full)', moKeyword: 'File name (optional: a keyword to look for)', moBranch: 'branch {name}', moCopies: 'annotated on {n} branches', moSearching: 'Looking for annotations …', moNeedTwo: 'Comparing takes at least two annotations.',
  moFetching: 'Fetching the annotation of {name} …', moComparing: 'Comparing …', moTaking: 'Sentences everybody agrees on are taken: {k}/{n}', moNoFile: '{name} has no {path}',
  moProgress: '{done} of {n} sentences decided', moMerge: 'Merge into {base}…', moAgreement: 'Agreement (AnCast++, {n} sentences)', moPair: 'Compared', moSent: 'Sentence graphs', moModal: 'Modal', moTemporal: 'Temporal', moCoref: 'Coreference', moComp: 'Comprehensive', moSame: 'Identical sentences', moSentF: 'AnCast F of this sentence', moAncast: 'F scores of AnCast++ (Sun & Xue 2024): sentence graphs by labeled relations; modal, temporal and coreference over the document; comprehensive is the four together.',
  moSentence: 'Sentence {n}', moAllSame: 'The annotations are identical; taken as it is.', moDiffer: 'AnCast F of this sentence: {f} (concepts {c})', moNoGraph: 'One of the annotations has no graph for this sentence.',
  moUse: 'Use this one', moUsed: '✓ This is the one in use', moOpenPr: 'pull request #{n}', moDocLevel: 'Document level',
  moDifferences: 'Differences ({n})', moNoDifferences: 'Compared triple by triple, the two do not differ.', moOnlyA: 'only {a} has it', moNothing: '(nothing)',
  moKind: { node: 'node', concept: 'concept', attribute: 'attribute', alignment: 'alignment', role: 'role', relation: 'relation', top: 'top', document: 'document-level relation', 'document-label': 'document-level label', unreadable: 'cannot be read' },
  moAsk: 'Have a model explain these differences', moAskAll: 'Have a model go through all {n} sentences that differ', moAsking: 'The model is reading sentence {n} …', moModel: 'What the model says', moPrefer: { A: 'prefers {a}', B: 'prefers {b}', either: 'either is fine', neither: 'neither is right' },
  moResult: 'This sentence in the merged version', moFrom: 'taken from {who}', moEdited: 'taken from {who}, then changed by hand', moUndecided: 'Not decided yet: use one of the two, or use one and then change it.', moEdit: '✎ Change it myself (this sentence, in the expert mode)', moBack: 'Come back to Moderate when done.',
  moPrev: 'Previous', moNext: 'Next undecided', moDropped: '{n} document-level relations across sentences did not fit the annotation now used for the other sentence and were left out: {list}',
  moMergeTitle: 'Merge into {base}', moMergeDesc: 'The version decided on is written to a new branch adjudicate/…, a pull request is opened (saying which annotations were compared, how much they agree, and whose each sentence is), and it is merged into {base}.',
  moMergeLeft: '{n} sentences are not decided (sentence {list}): they are empty in the merged version.', moCloseOthers: 'Close the annotators\' pull requests after merging (with a note)', moMergeGo: 'Merge', moMergeTitleLabel: 'Title of the pull request',
  moMerged: 'Merged: pull request #{n}', moNotMerged: 'Pull request #{n} is open but could not be merged ({e}): merge it on GitHub.', moLeave: 'Another file',
});
