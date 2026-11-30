/** Interface strings, Chinese and English. t(key, {var}) fills {var}. */

const ZH = {
  nextAll: '所有句子：下一步', nextAllTitle: '每一句各运行一步（句子之间同时跑）；还没确认上一步的句子不动', exportUmrShort: '导出 .umr',
  allNextDone: '运行了 {ran} 步（{errors} 处出错）· {awaiting} 句等你确认 · {done} 句已完成 · {blocked} 句要先完成前面的 wave',
  confirmFirst: '先确认：{list}，再运行下一步。', itemDone: '这一项的步骤都完成并确认了。',
  checkStep: '{id} 跑完了：检查输出，正确就确认，再运行下一步。',
  confirm: '✓ 正确，确认', confirmNext: '✓ 确认并运行下一步', confirmedTag: '已确认', awaitTag: '待确认',
  awaitHelp: '这一步跑完了：对就确认；不对就加提示重跑，或者直接修改。确认之前，这一句不会运行下一步。快捷键：Enter 确认并运行下一步，Tab 加提示重跑。',
  hintRerun: '💬 加提示重跑', editDirect: '✎ 直接修改', hintGo: '带提示重跑', hintClear: '去掉提示再重跑', hintNow: '这一步带着提示：',
  hintPlaceholder: '比如：这里应该是 and，不是 none，两个分句各是一个 part',
  hintWhere: '提示写在输入的后面（「{label}…」），模型带着它重跑这一步；以后重跑这一步也会带上。',
  hintWhereJev: 'sent_type 由 Jev 回答封闭问题：提示放进 Jev 看到的 state（「{label}…」），带着它重跑。',
  errorHelp: '这一步出错了：加提示重跑，或直接修改给出正确结果。', runFirst: '▶ 运行第一步',
  penmanTitle: 'Penman：只看关系和内容。<node: …> 由下一步展开，<outside: …> 指向片段外的节点。', jsonTitle: 'JSON（可修改）',
  goNeeds: '去那里',
  docLang: '语言', langAuto: '自动（有汉字就是中文，否则英文）',
  importFormat: '导入格式', fmtLines: '文本 .txt：每行一句', fmtSplit: '文本 .txt：自动分句',
  fmtUmr: 'UMR 文件 .umr：抽出原文重新标注（忽略原来的标注）',
  fmtLoad: 'UMR 文件 .umr：载入已有的标注（自动判断按字还是按词对齐，按词的转成按字），每一步都能重跑',
  loadedReport: '载入了已有标注：{n} 句，{steps} 步。{how}', loadedHow: { char: '原文件按字对齐，照原样载入。', word: '原文件按词对齐，已转换成按字对齐。', token: '英文按词（token）对齐，照原样载入。' },
  loadedProblems: '{n} 处没能放进来：{list}',
  liveJev: 'Jev 在回答第 {round} 轮的 {n} 个问题…', liveLlm: '{model} 正在写这一步…', liveJevShort: 'Jev 正在回答', liveLlmShort: '模型正在运行', elapsed: '{s} 秒',
  loadedMerged: '原文件有 {n} 处把同一个词、同一个概念写成了两个节点，按 span 和概念合成了一个。',
  modelPick: '模型', modelPickGen: 'wave 0（umr_generate）由哪个模型生成整句的图', generatedTag: '生成', generatedNote: 'wave 0 生成、规则转换来的（算已确认）。可以重跑、带提示重跑（按节点性质重新解析）；整句的改动在右栏提。', convertApplied: '转换：载入了 {steps} 步', toolManual: '自己调用工具', toolArgs: '参数（JSON）', toolCall: '调用', toolSimulated: '替这一步模拟的调用', toolByHand: '人工调用', modelPickTitle: '之后的 agent 步骤（discourse、predicate…）由哪个模型跑；sent_type 仍问 Jev', defaultTag: '默认', modelPicked: '之后的步骤用 {model}（{via}）', madeBy: '这一步由 {model} 生成',
  savedAt: '已暂存 {time}', savedTitle: '标注进度自动暂存在这个浏览器里（不上传）', restoring: '恢复上次的进度…',
  restoreTitle: '接着上次的继续？', restoreAsk: '这篇文档在这个浏览器里有暂存的进度（{when}）：{steps} 步已完成，{confirmed} 步已确认。',
  restoreYes: '接着上次的继续', restoreNo: '重新开始（丢掉暂存）', restored: '已恢复上次的进度：{steps} 步已完成，{confirmed} 步已确认。', loadedTag: '导入', loadedNote: '从文件载入的结果（算已确认）。可以重跑这一步，或加提示重跑。',
  via: { openrouter: '经 OpenRouter', anthropic: 'Anthropic 直连', openai: 'OpenAI 直连' },
  viaOf: { anthropic: 'Anthropic 的模型走', openai: 'OpenAI 的模型走' }, viaHow: { auto: '自动：有自家 key 就直连，否则（或直连被拒时）经 OpenRouter', direct: '只用自家 key 直连', openrouter: '只经 OpenRouter' }, viaNote: '同时填了 OpenRouter 和自家 key 时，在这里选走哪一个。',
  roleNames: { haiku: 'agent 步骤（wave 2、3）', generate: 'wave 1 整句生成、改这一句的图', reflect: '反思这一步' },
  tabGraph: '图', tabUmr: 'UMR 文本', fragment: '画出来的图片段（虚线框 = 交给下一步的占位）',
  graphOf: '第 {n} 句的图', graphHelp: '框 = 节点（概念 / 变量 · 对齐的字）；蓝框 = 当前这一步写的；橙色虚线 = 重入。点框跳到写它的那一步，悬停看对齐的字。',
  fit: '适应宽度', noGraph: '这一句还没有图：在 wave 1 运行这一句。', docRels: '文档级关系（{n}）',
  umrNote: '这一句的 .umr（output handler 拼出；单字编号；自动补齐的 alignment 标黄）。',
  jevTitle: 'kind: jev：规则列选项，Jev 回答封闭问题', haikuTitle: 'kind: agent：skill.md 作为提示词交给顶部所选的模型（默认 Haiku）', tabTools: '工具调用', noTools: '没有工具调用。', retried: '第一次的回答不合格，已重试',
  title: 'SkillParse 工作台', skillset: 'Skill', document: '文档', import: '导入…', stop: '停止',
  export: '导出 ▾', exportUmr: '.umr 文件（自动补齐 alignment）', exportUmrRaw: '.umr 文件（alignment 保持原样）',
  docNodes: '可以指向的节点：这一句 {n} 个，前面几句 {m} 个（直接修改时用左边的编号）', docEarlier: '前面几句',
  timerTitle: '第 {n} 句在 {wave} 这一波上花的时间（页面在前台时计时）', timerPaused: '暂停：页面不在前台',
  timerMenuNote: '每一句在每一波上花的时间：页面在前台、左边选中这一句时计时。', timerSentence: '句子', timerTotal: '合计',
  timerReset: '这篇文档的计时清零', timerResetAsk: '把「{doc}」的计时全部清零？',
  exportTrain: '训练数据（JSONL，已确认的步骤）', exportTrainAll: '训练数据（JSONL，含未确认的步骤）',
  trained: '已导出 {n} 条训练数据：{file}', trainedLeft: '（{left} 个未确认的步骤没有导出）',
  exportJson: '工作记录（JSON）', exportSkills: '改过的 skill 文件（JSON）', settings: '设置', close: '关闭',
  context: '上下文', contextGloss: 'wave · for_each · 窗口', skills: 'Skill 栏', skillsGloss: 'registry',
  generated: '生成内容', steps: '步骤', stepsGloss: '点一步运行或查看', ai: 'AI', aiGloss: '反思当前这一步',
  booting: '正在启动 Python…', ready: '就绪',
  opening: '打开 {skillset} · {doc} …',
  wave: 'wave {n}', start: '起点', forEach: 'for_each', parallel: '并行', contextVars: 'context（每一步都拿到）',
  inputVars: 'input（只给起点）', windowTitle: '窗口：{var}', windowSrc: '取 {src} 的 [{a}, {b})',
  prevN: '前 {n} 句', winBefore: '前', winAfter: '句', thisOnly: '只看这一句', withCurrent: '含本句', default: 'registry 默认',
  restartNote: '已开始的句子要重新开始（↻）才会用新窗口。', items: 'for_each 项（{n}）',
  episodeCtx: '这一项的 context', notStarted: '这一项还没开始。',
  needs: '要先完成并确认：{list}', restart: '↻ 重新开始',
  runNext: '▶ 运行下一步', stale: '前面的结果改过了，这一项可能过时；可以重新开始。',
  shared: '共用文件',
  tabOutput: '输出', tabInput: '输入', tabJev: '问答', tabPrompt: '输入与提示词', promptNote: '模型拿到的输入（Markdown），下面是同时给它的 system 和说明（skill.md），以及原始的值。', docFollowed: '句子有改动，可以检查一下 document 有没有改动（指向这一步的文档级关系已跟着更新：改了 {changed} 条，去掉 {dropped} 条）。', features: '功能一览', fold: '折叠这一栏', unfold: '展开', keyNames: { openrouter: 'OpenRouter', anthropic: 'Anthropic', openai: 'OpenAI', typesafe: 'TypeSafe（Jev）' }, modelsNote: '这里不用选：每一项用顶栏选的模型（反思默认 Sonnet 5.5）；走哪个服务按上面填的 key 自动定：模型自家的 key（Anthropic、OpenAI）优先直连，没有就经 OpenRouter；直连发不出去（比如网络拦了 api.openai.com）或 key 被拒时，自动改经 OpenRouter，这次打开页面后面的调用也都走 OpenRouter。', modelsAll: '所有模型现在能不能用', needsKey: '没有能用的 key', modelNoKey: '选好了；现在还没有能用这个模型的 key（在设置里填）', jevVia: { typesafe: 'TypeSafe（直连）', openrouter: 'OpenRouter' }, jevUses: '用 {key} key 调 {model}。', jevNoKey: '还没有 {key} key：在上面「API key」里填。', otherSettings: '其他', listSep: '；', genAll: '▶▶ 生成整篇', userPanel: '右栏（registry 的 user_panel）', userPanelNote: '不属于任何一波：右栏每一栏用哪个 skill、上下文、模型，都按 registry.yaml 的 user_panel。', panelDesc: '写评论说这一句的图哪里要改（可以用 UMR 变量名、词或步骤编号）。模型读这一句的树和变量表，提出一组改动；在 UMR 文本和图上用颜色看过、勾选之后，由 {review} 执行。', panelPlaceholder: '例如：s1x2 的 ARG0 应该是 s1p；北京下面的名字不对', panelPropose: '提出改动', panelSummary: '改动方案', panelNoChanges: '模型没有提出改动。', panelCannot: '用不上：{why}', panelNewVar: '新节点 {a} 的变量名：{b}', panelTools: '工具调用（{n}）', panelApply: '执行勾选的 {n} 条', panelDiscard: '放弃', panelApplied: '执行了 {ok}/{n} 条；重新拆成步骤：改动的 {changed}，保留 {kept} 步。', panelDoc: '文档级关系：改了 {changed} 条，去掉 {dropped} 条。', previewTitle: '预览：勾选的 {n} 条改动', previewAdd: '绿：新增', previewDel: '红：删除', previewChg: '橙：修改', previewNote: '在右栏勾选、取消，这里跟着变；执行后才真正改动。', previewBefore: '原来的 UMR 文本', changedTag: '这一步是右栏的改动执行后重新拆出来的。', genAllTitle: '每一句依次生成、转换，跑完的步骤直接确认（之后仍可查看、重跑，或在右栏提改动）', genAllDone: '生成了 {n} 句。', genAllStopped: '第 {n} 句停下了：{e}', genMissing: '模型的回答里没有这一句', genRetry: '再问一次…',
  noNode: '在下面点一步。', edit: '修改输出', saveCorrection: '保存修改（作为人工结果）', cancel: '取消',
  machine: '机器输出', human: '人工修改', humanTag: '人工',
  rerun: '↻ 重跑这一步', run: '▶ 运行', badJson: '不是合法的 JSON：{e}', saved: '已保存，下面的步骤按你的结果重做。',
  questions: '{n} 个问题', round: '第 {n} 轮', noRounds: '这一步没有问 Jev。', noPrompt: '这一步不调模型。',
  error: '出错', children: '子节点', dropped: '没有建的子节点',
  aiHead: '这一步：{node}', aiNone: '先在下面选一步。',
  m1: '直接改 skill', m1Desc: '打开这一步的 skill 文件，改完保存，再重跑这一步。',
  m2: '改生成内容，自动找 skill 的问题', m2Desc: '在上面「✎ 直接修改」改成对的结果并保存；AI 比较机器输出和你的结果，找出 skill 哪里错并给出修改。',
  m2Ready: '你的修改和机器输出的差别：', m2None: '这一步还没有人工修改。', m2Go: '找出 skill 的问题',
  m3: '告诉 AI 哪里错了，由机器改', m3Desc: '用一句话说哪里不对，AI 改 skill。', m3Go: '让 AI 改 skill', m3Placeholder: '比如：“发生”应该是谓词，不该当成名词短语的一部分',
  selfGo: 'AI 自查这一步', thinking: 'AI 在看…', diagnosis: '诊断', layer: '问题在：{layer}',
  edits: '修改建议（{n}）', noEdits: '没有修改建议。', apply: '应用选中的修改', applied: '已应用 {ok}/{n} 条',
  failed: '没应用：{why}', verify: '重跑这一步验证', verifyOk: '✓ 重跑后得到了你的结果。',
  verifyDiff: '重跑后的输出和你的结果还有差别：', reapply: '把我的结果放回去', jumpUp: '跳到上游这一步',
  history: '这一步的记录', openFile: '打开 {f}',
  editorTitle: '编辑 {f}', mdRead: '阅读', mdEdit: '编辑原文', mdSource: '原文', save: '保存（新版本）', revert: '回到原始版本', versions: '版本（{n}）', original: '原始',
  savedVersion: '已保存。下一次运行这一步就用新版本。', syntax: '保存了，但 Python 有问题：{p}', diffWithPrev: '和上一版的差别',
  importTitle: '导入文档', importDesc: '选文件或粘贴文本，再选导入格式。中文按单字编号（对齐也按单字）。', paste: '或者粘贴文本：',
  importGo: '导入', docName: '文档名', imported: '已导入 {id}（{n} 句）',
  settingsTitle: '设置', keys: 'API key（只存在这个浏览器）', roles: '模型',
  jevBackend: 'Jev（回答 sent_type 的封闭问题）经哪里调用',
  concurrency: '同时运行的步数', saveSettings: '保存',
  exported: '已导出', alignAdded: '自动补了 {n} 个 alignment', nothing: '还没有结果可以导出。',
  stopped: '已停止', running: '运行中：{what}', doneRun: '完成 {n} 步',
};

const EN = {
  nextAll: 'All sentences: next step', nextAllTitle: 'Each sentence runs one step (sentences run side by side); a sentence whose last step is not confirmed stays put', exportUmrShort: 'Export .umr',
  allNextDone: 'Ran {ran} steps ({errors} errors) · {awaiting} sentences wait for your confirmation · {done} done · {blocked} wait for an earlier wave',
  confirmFirst: 'Confirm {list} first, then run the next step.', itemDone: 'Every step of this item is done and confirmed.',
  checkStep: '{id} finished: check its output, confirm it if it is right, then run the next step.',
  confirm: '✓ Correct, confirm', confirmNext: '✓ Confirm and run the next step', confirmedTag: 'confirmed', awaitTag: 'to confirm',
  awaitHelp: 'This step finished: confirm it if it is right; otherwise re-run it with a hint, or edit it directly. Until then this sentence runs no further step. Keys: Enter confirms and runs the next step, Tab re-runs with a hint.',
  hintRerun: '💬 Re-run with a hint', editDirect: '✎ Edit directly', hintGo: 'Re-run with this hint', hintClear: 'Remove the hint and re-run', hintNow: 'This step runs with a hint:',
  hintPlaceholder: 'e.g. this should be "and", not "none": each clause is one part',
  hintWhere: 'The hint is written after the input ("{label}…") and the model runs the step again with it; later re-runs of this step keep it.',
  hintWhereJev: 'sent_type is answered by Jev (closed questions): the hint goes into the state Jev sees ("{label}…") and the step runs again.',
  errorHelp: 'This step failed: re-run it with a hint, or edit it directly.', runFirst: '▶ Run the first step',
  penmanTitle: 'Penman: relations and content only. <node: …> is built by a later step; <outside: …> points to a node outside the fragment.', jsonTitle: 'JSON (editable)',
  goNeeds: 'Go there',
  docLang: 'Language', langAuto: 'Automatic (Chinese if it has Chinese characters, else English)',
  importFormat: 'Import as', fmtLines: 'Text .txt: one sentence per line', fmtSplit: 'Text .txt: split into sentences',
  fmtUmr: 'UMR file .umr: take its text and annotate again (its annotation is ignored)',
  fmtLoad: 'UMR file .umr: load its annotation (character or word alignment is detected; word alignment is converted to characters); every step can be re-run',
  loadedReport: 'Loaded the annotation: {n} sentences, {steps} steps. {how}', loadedHow: { char: 'The file aligns characters; loaded as it is.', word: 'The file aligns words; converted to characters.', token: 'English aligns words (tokens); loaded as it is.' },
  loadedProblems: '{n} could not be placed: {list}',
  liveJev: 'Jev is answering round {round} ({n} questions)…', liveLlm: '{model} is writing this step…', liveJevShort: 'Jev is answering', liveLlmShort: 'a model is running', elapsed: '{s} s',
  loadedMerged: 'In {n} places the file wrote the same word and concept as two nodes; by span and concept they are one.',
  modelPick: 'Model', modelPickGen: 'Which model writes a whole sentence in wave 0 (umr_generate)', generatedTag: 'generated', generatedNote: 'Generated in wave 0 and converted by the rule (counts as confirmed). Re-run it (with a hint): parsed again by its skill; a change of the whole sentence is proposed in the right pane.', convertApplied: 'Converted: {steps} steps loaded', toolManual: 'Call a tool yourself', toolArgs: 'Arguments (JSON)', toolCall: 'Call', toolSimulated: 'made for this step', toolByHand: 'by hand', modelPickTitle: 'Which model runs the agent steps (discourse, predicate, …) from now on; sent_type still asks Jev', defaultTag: 'default', modelPicked: 'Next steps run on {model} ({via})', madeBy: 'Written by {model}',
  savedAt: 'Kept {time}', savedTitle: 'Your progress is kept in this browser automatically (never uploaded)', restoring: 'Restoring your last progress…',
  restoreTitle: 'Go on from last time?', restoreAsk: 'This browser has kept progress on this document ({when}): {steps} steps done, {confirmed} confirmed.',
  restoreYes: 'Go on from last time', restoreNo: 'Start over (discard it)', restored: 'Restored your last progress: {steps} steps done, {confirmed} confirmed.', loadedTag: 'loaded', loadedNote: 'Loaded from the file (counts as confirmed). Re-run this step, or re-run it with a hint.',
  via: { openrouter: 'through OpenRouter', anthropic: 'Anthropic, direct', openai: 'OpenAI, direct' },
  viaOf: { anthropic: 'Anthropic models go', openai: 'OpenAI models go' }, viaHow: { auto: 'Automatic: direct with the maker\'s own key, else (or when the direct call is refused) through OpenRouter', direct: 'Direct, with the maker\'s own key only', openrouter: 'Through OpenRouter only' }, viaNote: 'With both an OpenRouter key and a maker\'s own key filled in, this picks which one is used.',
  roleNames: { haiku: 'Agent steps (waves 2, 3)', generate: "Wave 1 and changing a sentence's graph", reflect: 'Reflecting on a step' },
  tabGraph: 'Graph', tabUmr: 'UMR text', fragment: 'The fragment drawn (dashed = placeholders handed to the next steps)',
  graphOf: 'Sentence {n} graph', graphHelp: 'Box = node (concept / variable · aligned words); blue = written by the selected step; orange dashed = re-entrancy. Click a box to go to the step that wrote it; hover to see its words.',
  fit: 'Fit width', noGraph: 'No graph for this sentence yet: run it in wave 1.', docRels: 'Document-level relations ({n})',
  umrNote: "This sentence's .umr (assembled by the output handler; one token per character in Chinese; filled-in alignments highlighted).",
  jevTitle: 'kind: jev: rules list the options, Jev answers closed questions', haikuTitle: 'kind: agent: the skill.md is the prompt, answered by the model chosen at the top (Haiku by default)', tabTools: 'Tool calls', noTools: 'No tool calls.', retried: 'The first answer was invalid and was retried',
  title: 'SkillParse Workbench', skillset: 'Skills', document: 'Document', import: 'Import…', stop: 'Stop',
  export: 'Export ▾', exportUmr: '.umr file (alignment filled in)', exportUmrRaw: '.umr file (alignment as produced)',
  docNodes: 'Nodes to point at: {n} in this sentence, {m} in the earlier ones (use the ids on the left when editing)', docEarlier: 'Earlier sentences',
  timerTitle: 'Time spent on sentence {n} in the {wave} wave (counted while the page is in front)', timerPaused: 'paused: the page is not in front',
  timerMenuNote: 'Time spent on each sentence in each wave: counted while the page is in front and the sentence is selected on the left.', timerSentence: 'Sentence', timerTotal: 'Total',
  timerReset: 'Reset this document\'s times', timerResetAsk: 'Reset every time kept for "{doc}"?',
  exportTrain: 'Training data (JSONL, confirmed steps)', exportTrainAll: 'Training data (JSONL, with unconfirmed steps)',
  trained: 'Exported {n} training examples: {file}', trainedLeft: ' ({left} unconfirmed steps left out)',
  exportJson: 'Work record (JSON)', exportSkills: 'Edited skill files (JSON)', settings: 'Settings', close: 'Close',
  context: 'Context', contextGloss: 'waves · for_each · windows', skills: 'Skills', skillsGloss: 'registry',
  generated: 'Generated', steps: 'Steps', stepsGloss: 'click a step to run or inspect it', ai: 'AI', aiGloss: 'reflect on this step',
  booting: 'Starting Python…', ready: 'Ready',
  opening: 'Opening {skillset} · {doc} …',
  wave: 'wave {n}', start: 'start', forEach: 'for_each', parallel: 'parallel', contextVars: 'context (every step gets it)',
  inputVars: 'input (the start skill only)', windowTitle: 'Window: {var}', windowSrc: 'items [{a}, {b}) of {src}',
  prevN: '{n} before', winBefore: '', winAfter: 'items before', thisOnly: 'this one only', withCurrent: 'include this one', default: 'registry default',
  restartNote: 'Items already started use the new window once restarted (↻).', items: 'for_each items ({n})',
  episodeCtx: "This item's context", notStarted: 'This item has not started.',
  needs: 'Needs first (done and confirmed): {list}', restart: '↻ Restart',
  runNext: '▶ Run next step', stale: 'Something it reads has changed since; restart it to redo.',
  shared: 'Shared files',
  tabOutput: 'Output', tabInput: 'Input', tabJev: 'Q&A', tabPrompt: 'Input & prompt', promptNote: 'The input as the model gets it (Markdown); below, the system prompt and instructions (skill.md) it got with it, and the raw values.', docFollowed: 'The sentence changed: you may check whether the document level did (its relations to this step followed it: {changed} changed, {dropped} dropped).', features: 'Features', fold: 'Fold this pane', unfold: 'Open', keyNames: { openrouter: 'OpenRouter', anthropic: 'Anthropic', openai: 'OpenAI', typesafe: 'TypeSafe (Jev)' }, modelsNote: 'Nothing to choose here: each runs the model picked in the toolbar (reflection: Sonnet 5.5 by default), through the service the keys above reach: the model maker\'s own key (Anthropic, OpenAI) directly when it is there, else OpenRouter; when a direct call cannot get through (a network blocking api.openai.com) or the key is refused, it goes through OpenRouter, and so do the later calls of this visit.', modelsAll: 'Every model, and whether it can run now', needsKey: 'no key reaches it', modelNoKey: 'Picked; no key reaches this model yet (add one in Settings)', jevVia: { typesafe: 'TypeSafe (direct)', openrouter: 'OpenRouter' }, jevUses: 'Calls {model} with the {key} key.', jevNoKey: 'No {key} key yet: add it under API keys above.', otherSettings: 'Other', listSep: '; ', genAll: '▶▶ Generate all', userPanel: 'Right pane (the registry\'s user_panel)', userPanelNote: 'Not in any wave: which skill, context and model each card of the right pane uses is set in registry.yaml\'s user_panel.', panelDesc: 'Comment on what to change in this sentence\'s graph (by UMR variables, words or step ids). The model reads the sentence\'s tree and variables and proposes changes; you look at them in color on the UMR text and the graph, pick them, and {review} applies them.', panelPlaceholder: 'e.g. the ARG0 of s1x2 should be s1p; the name under s1c is wrong', panelPropose: 'Propose changes', panelSummary: 'Proposed changes', panelNoChanges: 'The model proposed no change.', panelCannot: 'Cannot be applied: {why}', panelNewVar: 'The new node {a} is named {b}', panelTools: 'Tool calls ({n})', panelApply: 'Apply the {n} picked', panelDiscard: 'Discard', panelApplied: 'Applied {ok}/{n}; the steps made again: changed {changed}, kept {kept}.', panelDoc: 'Document-level relations: {changed} changed, {dropped} dropped.', previewTitle: 'Preview: the {n} picked changes', previewAdd: 'green: added', previewDel: 'red: deleted', previewChg: 'orange: changed', previewNote: 'Pick or unpick them in the right pane and this follows; nothing changes until they are applied.', previewBefore: 'The UMR text as it is', changedTag: 'This step was made again after a change applied from the right pane.', genAllTitle: 'Each sentence in turn is generated and converted; finished steps are confirmed (they can still be looked at, re-run, or changed from the right pane)', genAllDone: '{n} sentences generated.', genAllStopped: 'Stopped at sentence {n}: {e}', genMissing: 'the answer has no such sentence', genRetry: 'asking once more …',
  noNode: 'Click a step below.', edit: 'Edit output', saveCorrection: 'Save (as the human result)', cancel: 'Cancel',
  machine: 'Machine output', human: 'Human correction', humanTag: 'human',
  rerun: '↻ Re-run this step', run: '▶ Run', badJson: 'Not valid JSON: {e}', saved: 'Saved; the steps below are redone from your result.',
  questions: '{n} questions', round: 'Round {n}', noRounds: 'This step asked Jev nothing.', noPrompt: 'This step calls no model.',
  error: 'Error', children: 'Children', dropped: 'Children not made',
  aiHead: 'This step: {node}', aiNone: 'Pick a step below first.',
  m1: 'Edit the skill yourself', m1Desc: "Open this step's skill files, save, and re-run the step.",
  m2: 'Correct the output, find the skill problem', m2Desc: 'Use "✎ Edit directly" above to write the right result; the AI compares it with the machine output and proposes a skill edit.',
  m2Ready: 'Your correction against the machine output:', m2None: 'No human correction on this step yet.', m2Go: 'Find the skill problem',
  m3: 'Tell the AI what is wrong, let it edit', m3Desc: 'Say in a sentence what is wrong; the AI edits the skill.', m3Go: 'Have the AI edit the skill', m3Placeholder: 'e.g. "occurred" should be the predicate, not part of the noun phrase',
  selfGo: 'Let the AI check this step', thinking: 'The AI is looking…', diagnosis: 'Diagnosis', layer: 'Problem in: {layer}',
  edits: 'Proposed edits ({n})', noEdits: 'No edits proposed.', apply: 'Apply selected edits', applied: 'Applied {ok}/{n}',
  failed: 'Not applied: {why}', verify: 'Re-run this step to check', verifyOk: '✓ The step now produces your result.',
  verifyDiff: 'After the re-run the output still differs from yours:', reapply: 'Put my result back', jumpUp: 'Go to the upstream step',
  history: 'History of this step', openFile: 'Open {f}',
  editorTitle: 'Edit {f}', mdRead: 'Read', mdEdit: 'Edit source', mdSource: 'source', save: 'Save (new version)', revert: 'Back to the original', versions: 'Versions ({n})', original: 'original',
  savedVersion: 'Saved. The next run of this step uses it.', syntax: 'Saved, but the Python has a problem: {p}', diffWithPrev: 'Change from the previous version',
  importTitle: 'Import a document', importDesc: 'Pick a file or paste text, then choose how to read it. Chinese is numbered one character per token (so are alignments).', paste: 'Or paste text:',
  importGo: 'Import', docName: 'Name', imported: 'Imported {id} ({n} sentences)',
  settingsTitle: 'Settings', keys: 'API keys (kept in this browser only)', roles: 'Models',
  jevBackend: "Where Jev (sent_type's closed questions) is called",
  concurrency: 'Steps run at once', saveSettings: 'Save',
  exported: 'Exported', alignAdded: 'filled in {n} alignments', nothing: 'Nothing to export yet.',
  stopped: 'Stopped', running: 'Running: {what}', doneRun: 'Done, {n} steps',
};

let lang = null;
try { lang = localStorage.getItem('skillparse_lang'); } catch { /* storage blocked */ }
if (lang !== 'zh' && lang !== 'en') lang = (navigator.language || 'zh').toLowerCase().startsWith('en') ? 'en' : 'zh';

export function getLang() {
  return lang;
}

export function setLang(next) {
  lang = next;
  try { localStorage.setItem('skillparse_lang', next); } catch { /* fine */ }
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

export function applyStatic() {
  const root = document;
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
}
