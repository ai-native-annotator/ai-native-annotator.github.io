# SkillParse 工作台（`index.html`）：调用方式

这份文档写的是网页现在怎么运行：从点一个按钮，到浏览器里的 Python、模型服务，再到写出 `.umr` 文件，每一层谁调用谁、传什么、存在哪。

---

## 1. 总览

```
浏览器页面（JS，ES modules）                        Web Worker                      外部服务
┌────────────────────────────────┐  postMessage  ┌──────────────────────────┐
│ app.js       启动、工具栏       │ ────────────▶ │ infra/py-worker.js        │
│ modes/       四种模式的界面     │ ◀──────────── │  Pyodide 0.26.4 (CPython  │
│ components/  各模式共用的部件   │ {id, ok|error} │  的 WebAssembly 版)       │
│ state/       状态 S、运行步骤   │               │  bridge/sp_bridge.py      │
│ services/    调模型、GitHub ────┼───────────────┼─────────────────────────▶ OpenRouter / Anthropic / OpenAI / GitHub
│ i18n/        中英文字符串       │               │    ← 唯一入口 call(method, json)
│ infra/       Worker、存储、DOM  │               │  bridge/ 其余模块、/sp 下的 skill │
└────────────────────────────────┘               └──────────────────────────┘
```

- **没有服务器**：页面是 GitHub Pages 上的静态文件。Python 在浏览器的 Web Worker 里运行（Pyodide），模型请求由浏览器用你填的 key 直接发给服务商。
- **Python 在浏览器里跑流程**：`data/skillparse/skills/` 是全部 skill，统一放在一处：`skills/<语言>/` 是一套流程（`registry.yaml` 和它的 skill），`skills/shared/` 是几套流程共用的文件（某套流程自己的目录里有同路径的文件就用自己的），`skills/tools/` 是所有 skill 都能用的工具。`engine/` 是 registry 的解析和 UMR 输入输出模块。这些文件启动时写进 Pyodide 的虚拟文件系统 `/sp`（路径相同；共用文件由 `MANIFEST.json` 放进每套流程）。页面自己的 Python 是 `data/skillparse/bridge/` 下的模块（见第 2 节）。
- **一步一步来**：每一句是一个 episode，里面是一棵步骤树。每一步跑完都要人确认（或修改、带提示重跑）后，这一句才能跑下一步。
- **JS 分层**：`js/` 下的目录是一层一层的，`infra` < `i18n` < `services` < `state` < `components` < `modes` < `app.js`，每一层只能 import 自己和它下面的层；两种模式之间不互相 import，共用的东西放在 `components/`。`test/module-structure.test.mjs` 守着这条规则。

---

## 2. 文件一览

**页面（`js/`）**

| 文件 | 作用 |
|---|---|
| `index.html` | 页面骨架：工具栏、四个栏（上下文 / Skill / 生成内容+步骤 / AI）、对话框；`<head>` 里的模块清单（`modulepreload`）由 `node scripts/build-preload.mjs` 写 |
| `css/skillparse.css` | 样式（颜色变量、深色模式、运行动画） |
| `js/app.js` | 启动（`boot`）、工具栏按钮接线（`wire`） |
| `js/infra/py.js` · `py-worker.js` | `py(method, args)`：发给 Worker、等结果；Worker 加载 Pyodide、写入文件、调 `sp_bridge.call` |
| `js/infra/boot-check.js` | 页面没启动起来时（主机上新旧脚本混用）绕过缓存重取脚本再刷新 |
| `js/infra/local.js` | localStorage（JSON），以及页面用到的每一个 key（`KEYS`，只在这一处写） |
| `js/infra/db.js` | IndexedDB：暂存的工作、导入过的文档；会一直变大的东西（改过的 skill 文件的全部版本、审定中的标注）也在这里，启动时读进内存 |
| `js/infra/dom.js` · `diff.js` | DOM 小工具（`h`、`clear`、提示、对话框）；行级 diff、JSON 显示格式（`[]` 内不换行） |
| `js/i18n/index.js` · `zh.js` · `en.js` | `t(key)`；页面自己的中英文字符串。各模式、各部件自己的字符串在它旁边的 `strings.js` |
| `js/services/models/` | 调模型：`settings.js`（有哪些模型、每个角色用哪个、走哪条线路、key）、`anthropic.js`、`openai.js`（OpenRouter 的 chat completions 和 OpenAI 的 `/v1/responses`）、`jev.js`、`http.js`；`index.js` 是 `llm()` 和对外的出口 |
| `js/services/github.js` | GitHub REST：取文件、开分支、提 pull request、合并 |
| `js/services/skill-files.js` | 这个浏览器改过的 skill 文件及其版本 |
| `js/state/session.js` | 页面状态 `S`、`render()`、打开文档、选阶段 / 句子 / 步骤、暂存调度、人工修改 |
| `js/state/runner.js` | 运行步骤：`drive` / `runNode` / `runNext` / `runNextAll`、确认、并发槽、停止 |
| `js/state/panel.js` · `generate.js` | 右栏的 skill（`user_panel`）；整篇、整句生成 |
| `js/state/modes.js` | 四种模式的切换 |
| `js/components/graph-panel.js` · `graph-view.js` | 一句的图：词、SVG、文档级关系；把图画成 SVG |
| `js/components/penman-view.js` | 把一步的输出写成 Penman（`<node: …>` / `<outside: …>`）；document 一步的节点编号写成 full span 和概念，`docNodes` 列出它能指的节点 |
| `js/components/text-view.js` | 原文的显示，专家和审定共用：`sentenceLine`（一句，token 各一个 span）、`spanOf`、`light` / `lightVars`（把节点对应的词标亮）、`articleView`（全文，每句一行，节点变量写在词后）、`refVars`（把一段文字里写着的变量变成可以指的地方，后面写上它指的词） |
| `js/components/relations.js` · `change-line.js` | 文档级关系的查看和修改（也是 `sentenceOfVar`、`wordsOf` 的所在）；改动：一条写成一行（`changeLine`）、一组改动的列表（`changeList`，专家、Raw、审定都用它）、带颜色标记的文本行（`markedLines`） |
| 共用的小件 | 写新代码前先看这里有没有：`infra/dom.js` 的 `loading`（转圈）、`extLink`（新标签页的链接）、`composing`（输入法正在组字的按键）、`download`；`i18n` 的 `tOr`（没有这条文案时用备用文字）；`state/panel.js` 的 `changeSentence`、`applyBySentence`（改动按句应用）、`previewPanel` / `clearPreview`（改动的彩色预览）；`state/session.js` 的 `useSentenceWave`；Python `bridge/common.py` 的 `var_sentence` |
| `js/components/dialogs.js` · `github-ui.js` | 设置、导入、导出、询问是否恢复暂存；GitHub 菜单（打开仓库里的文件、提交标注） |
| `js/components/layout.js` · `timer.js` · `md.js` | 四栏折叠；计时；skill.md 的 Markdown 渲染 |
| `js/modes/raw/` | Raw 模式的四个栏：`pane-context.js`（阶段、for_each 项、上下文窗口）、`pane-skills.js`（Skill 栏和文件编辑器）、`pane-work.js`（图、输出、输入、问答、提示词、工具调用、UMR 文本，步骤树和运行栏）、`pane-ai.js` · `reflect.js`（右栏 AI：改这一句的图，改 skill） |
| `js/modes/expert/` | 专家模式：`index.js`（列表、对话、一句的视图）、`state.js`（两次绘制之间记着的东西）、`edit.js`（就地改：UMR 文本和图上的概念、关系、属性、对齐；句子里标词）、`tools.js`（这一句的工具调用和人自己查）、`document.js`（全文视图）、`strings.js` |
| `js/modes/moderate/` | 审定模式：`index.js`（列表和总的绘制）、`state.js`（界面状态、存在浏览器里的 session）、`work.js`（新的一份：把句子放进去、一句重新来、数还有几处）、`setup.js`（找标注、开始）、`sentence.js`（一句：新的一份、旁边每位标注者一栏、逐处决定）、`document.js`（全文：上面是原文，下面是所有句子的文档级关系，有差别的就地决定）、`merge.js`（合并）、`strings.js` |
| `js/modes/apprentice/` | 学徒模式：`index.js` 和 `strings.js` |

**Python 和数据（`data/skillparse/`）**

| 文件 | 作用 |
|---|---|
| `MANIFEST.json` | Worker 要写进 `/sp` 的文件清单：`{/sp 下的路径: 存这个文件的地方}`（增删文件后 `python3 scripts/build_manifest.py` 重写） |
| `bridge/sp_bridge.py` | 唯一入口 `call`、页面能调的方法清单（`METHODS`，其中只读的是 `READS`）、`Session`（文档、skill 文件、多人标注的比较） |
| `bridge/registry_engine.py` | 打开的文档的引擎 `RegistryEngine`：由下面几个模块拼成一个类 |
| `bridge/runner.py` | 一步一步跑 registry：一步怎么问、怎么答、怎么检查、确认、修改 |
| `bridge/worktree.py` | 一个阶段读到的东西：文档、前面的阶段建好的树、一句的节点表 |
| `bridge/output.py` | 步骤拼成的结果：`.umr`、一句的图（节点和边）、步骤树的文字 |
| `bridge/kept.py` | 暂存的快照（`snapshot` / `restore`）、训练数据、导出 |
| `bridge/tools.py` | skill 的工具：找到、描述给模型、替一步运行 |
| `bridge/panel.py` | 右栏的 skill（`user_panel`），以及整篇一次生成后分到各句 |
| `bridge/relations.py` | 文档级关系的手工修改，以及某一步改了之后关系跟着节点走 |
| `bridge/changes.py` | 改图：预览（每处差别着色）、执行 |
| `bridge/flags.py` | 专家模式「值得先看的地方」 |
| `bridge/documents.py` · `prompts.py` · `common.py` | `/sp/docs` 下的文档；给模型的提示词和答案的 schema；路径、阶段和 skill 的名字、步骤编号 |
| `bridge/umr_load.py` | 把已有 `.umr` 的标注拆成步骤 |
| `bridge/iaa.py` | 多人标注的比较（AnCast++） |
| `skills/zh` · `en` · `uz` | 各语言自己的文件：skill.md；中文另有 sent_type 的 `prompts.yaml`，乌兹别克语另有自己的 `registry.yaml`（先分词）和 `tokenizer` |
| `skills/shared/` | 各语言共用的（某语言自己的目录里有同路径的文件就用自己的）：`registry.yaml`（流程）、规则 `convert`、`apply_change`、`modal`，`local_change`、`reflect`，`sent_type` 和它用的 `jevlib.py`、`prompt_loader.py` |
| `skills/tools/` | 通用工具：`propbank.py`（`propbank_lookup`）、`search.py`（`search_annotations`、`search_guidelines`） |
| `engine/` | `registry.py`（registry 的解析和表达式）、`umrinputhandler.py`（读文档、分 token）、`umroutputhandler.py`（写 `.umr`） |
| `umr/SP_and_Discourse.csv` | UMR 的篇章关系列表（载入 `.umr` 时用来认 discourse 节点） |
| `resources/propbank/zh.json` · `en.json` | PropBank：每个 roleset 的角色和全部例子（`skills/tools/propbank.py` 读） |
| `FEATURES.zh.md` · `FEATURES.en.md` | 给用户看的功能一览：顶栏「?」按钮打开（按界面语言） |
| `resources/gold/zh/gold.json` · `gold/en/gold.json` | 金标标注，按语言分开：中文 35 篇 2,278 句（SkillParseUMR `newdata/` 31 篇 + modular-parsing `real-umr-data/chinese` 4 篇），英文 580 篇 31,147 句（SkillParseUMR `newdata/umr_en_normalized/`）；来源写在各自的 `SOURCE.md` |
| `resources/guidelines/umr_guidelines.md` | UMR 指南全文，修订版（HarnessOntologyAnnotation `guidelines-revised`，来源和 sha256 见同目录 `SOURCE.md`） |
| `resources/specification/` | UMR 规范：`umr_specification.md`（规范速查表）、`umr_schema.md`（UMR Schema 网站，`scripts/build_specification.py` 生成），`umr_specification` 工具按章节和条目查 |
| `docs/` | 网站不带文档：这个目录在页面的 Python 里是空的，导入的文档写在这里（`import_doc`），`delete_doc` 从这里删 |
| `vendor/` | penman 1.3.1、ancast 0.1.1 |

**脚本和测试**

| 文件 | 作用 |
|---|---|
| `scripts/build_manifest.py` · `build-preload.mjs` · `build_resources.py` | 重写 Python 文件清单；重写 `index.html` 的模块清单；从上游数据重建 `resources/`（金标、指南、PropBank） |
| `scripts/local_bridge.py` · `export_snapshot.py` | 不开浏览器、不调模型，在本机直接跑页面的 Python；改了拼图、载入或 bridge 之后，比较改动前后金标文档导出的结果 |
| `test/` | `npm test`：模块结构（import 的名字都有、分层）、中英文字符串的 key 一致、页面调的 Python 方法和 `METHODS` 一致、清单是最新的；`test/python/` 是 bridge 的测试（不需要浏览器，1 秒多） |
| `docs/verification/` | `npm run test:browser`：真实浏览器里跑（见该目录的 README） |

---

## 3. 启动

`index.html` 的 `<head>` 用 `modulepreload` 把页面的全部模块一次要来（否则浏览器要顺着 import 一层一层地找），然后加载 `js/app.js`，`boot()` 依次：

1. `setLang`、`applyStatic`（界面文字）、`wire()`（按钮）、`setRestoreAsker(askRestore)`，并注册页面隐藏/离开时的 `saveNow()`。
2. `bootPython()`（`infra/py.js`）新建 Worker `py-worker.js`，发 `__boot`；同时 `loadKept()`（`infra/db.js`）把 IndexedDB 里存着的 skill 文件版本、审定进度读进内存：
   - Worker 一开始就去取 `data/skillparse/MANIFEST.json` 和其中列的每个文件（几个路径共用的文件只取一次）、`vendor/` 下的两个 wheel，**同时** `importScripts` 加载 `https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js`、`loadPyodide({packages: ['pyyaml']})`。文件和 Pyodide 一起下载，不再等 Pyodide 装好才开始取文件；
   - 按清单的 `{路径: 文件}` 把每个文件写到 `/sp/路径`，解压 wheel 到 `/sp/vendor`；
   - `sys.path` 加上 `/sp/bridge`，`import sp_bridge`，调 `boot`（它交回有哪几套流程：`SKILLSETS`）。
   - 进度通过 `{type: 'progress', text}` 消息显示在状态栏。
3. 从 IndexedDB 取出这个浏览器导入过的文档（`allImports()`），逐个 `py('import_doc', {name, text, fmt})` 重新导入（Pyodide 的文件系统只在页面存在期间存在）。
4. `loadDocs()` → `py('docs')`，填文档下拉框。
5. 选要打开的文档：网址参数 `?skills=…&doc=…`，否则上次打开的（`lastOpen()`，localStorage `skillparse_last`），否则第一篇同语言文档。
6. `reopen(skillset, doc)` → `session.open()`（见第 5 节）。

---

## 4. 页面调 Python：`py()` → Worker → `call()`

```
state/runner.js 等  py('step', {w, i, nid})
  → infra/py.js   worker.postMessage({id, method: 'step', args})
  → infra/py-worker.js  call(method, JSON.stringify(args))
  → sp_bridge.call  SESSION.method(method)(**args)
       只有 METHODS 里列着的方法能调：Session 自己有的直接调，其余是当前 RegistryEngine 的
  ← '{"ok": …}' 或 '{"error": "类型: 消息", "trace": "…"}'
  ← py() resolve(ok) 或 reject(Error(error), err.trace)
```

**只读的调用之间，拼好的图留着。** 拼一句的图要读全文每一句（文档级关系会指到别的句子），而页面是一句一句要的（图、值得先看的地方、关系能指的节点）。`READS` 里的方法不改步骤，所以它们之间把拼好的整篇留着（`output.py`）；其余任何方法运行前先把它丢掉。40 句的文档上，`flag_counts` 从 2.5 秒降到 0.5 秒，逐句取 40 张图从 2 秒降到 0.14 秒。

Worker 是单线程的，所有 `py()` 调用按顺序排队执行。模型请求不在 Worker 里发，由页面发（见第 6 节），所以多句同时跑时，Python 只处理很短的步骤。

### 4.1 `Session` 的方法（文档和文件）

| 方法 | 参数 | 返回 | 谁调用 |
|---|---|---|---|
| `boot` | — | `{python}` | Worker 启动时 |
| `docs` | — | `[{id, sentences, lang}]` | `loadDocs` |
| `import_doc` | `name, text, fmt`（`txt-lines` / `txt-split` / `umr` / `umr-load`）`, lang?` | `{id, sentences, lang}` | 导入对话框、启动时重新导入 |
| `open` | `skillset`（`web-zh` / `web-en`）`, doc` | `describe()`，载入标注时多一个 `loaded` 报告 | `core.open` |
| `read_file` | `path`（`/sp` 下的相对路径） | 文件文本 | skill 编辑器、AI 栏 |
| `write_file` | `path, content` | `{ok, problem?}`（Python 文件会先编译检查） | 保存 skill、AI 改 skill、打开文档时应用这个浏览器的修改 |

### 4.2 `RegistryEngine` 的方法（一个文档 + 一套流程）

| 方法 | 作用 |
|---|---|
| `describe()` | 阶段、skills（kind、emit、文件、dispatcher 规则）、共用文件、窗口设置 |
| `items(w)` | 这个阶段的 for_each 项和各自状态（new / pending / review / error / done，可带 +stale） |
| `episode(w, i)` | 一项的步骤树（每步 id、skill、kind、状态、是否确认 / 人工 / 导入、提示、摘要）、`awaiting`、`needs` |
| `node(w, i, nid)` | 一步的全部数据：输入、输出、Jev 轮次、提示词、工具调用、错误 |
| `needs(w, i)` | 这一项读的前一阶段里还没完成并确认的项 |
| `start(w, i)` | （重新）开始一项：算上下文和起点输入，建根步骤（pending） |
| `next_step(w, i)` | 下一步是谁：`{node}` / `{running}` / `{awaiting}` / `{done}` |
| `step(w, i, nid, hint?)` | 开始跑一步（见 6.2）；返回 `{done…}` 或 `{need: 'jev' \| 'llm', …}` |
| `answer(w, i, nid, answers)` | 交回 Jev 这一轮的答案，返回下一轮或完成 |
| `tool(w, i, nid, name, args)` | 执行模型要调用的工具，返回文本 |
| `complete(w, i, nid, output)` | 交回模型的 `final_result`；格式不对会要求重答一次 |
| `fail(w, i, nid, error)` | 页面拿不到回答（没 key、网络、停止），这一步记为出错 |
| `confirm(w, i, nid)` | 确认这一步 |
| `set_output(w, i, nid, output)` | 人直接写这一步的输出（算确认），下面的步骤按它重建；重建出来技能、输入、挂法都没变的子步骤（比如占位没变的步骤）连同它下面的整棵子树原样保留 |
| `reset(w, i, nid)` | 清空这一步及下面所有步骤，回到 pending |
| `set_window(w, var, rng)` | 改上下文窗口（如前 5 句） |
| `render(auto_align)` | 写整篇 `.umr`（见第 8 节） |
| `graph(i)` | 第 i 句拼好的图，给页面画 SVG |
| `export()` | 工作记录 JSON（导出菜单） |
| `training(unconfirmed=False)` | 训练数据：每个跑完的步骤一条（导出菜单） |
| `snapshot()` / `restore(state)` | 暂存和恢复（见第 10 节） |
| `reload()` | skill 文件改了之后重新加载 registry 和模块 |

---

## 5. 打开文档：`core.open(skillset, doc)`

1. 有未存的改动就先 `saveNow()`，然后暂停自动暂存。
2. `py('open')` → `Session.open`：
   - 读 `/sp/docs/<doc>.umr`，判断语言；英文文档没有 `.txt` 时写一个（Words 用空格拼回），让输入模块按词切 token；
   - `RegistryEngine(skillset, registry.yaml, doc)`：`Registry.load`（`engine/registry.py`），`UMRInputHandler` 读文档（中文一字一个 token，连续的拉丁字母或数字算一个）；
   - 有 `<doc>.annotation`（以「载入已有的标注」导入的）就 `umr_load.load()`，报告放进 `loaded`。
3. 把这个浏览器改过的 skill 文件写回 `/sp`（`services/skill-files.js` 的最新版本 → `write_file`），再 `describe`。
4. 查 IndexedDB 有没有这篇文档 + 这套流程的暂存（`workKey = "<skillset>|<doc>"`）：有就弹「接着上次的继续？」
   - 继续：`py('restore', {state})`，回到上次的阶段和句子；
   - 重新开始：删掉暂存；
   - 关掉对话框：这次从头开始，但暂存先留着。
5. `refresh()` 画出各栏，记下 `lastOpen`，恢复自动暂存，状态栏显示载入 / 恢复的报告。

---

## 6. 跑一步

### 6.1 页面上的入口

| 按钮 | 位置 | 调用 |
|---|---|---|
| ▶ 运行第一步 / ▶ 运行下一步 | 步骤栏 | `runNext(i)` |
| ✓ 确认并运行下一步（Enter） | 输出栏、步骤栏 | `confirmAndNext(nid)`：`confirm` 后 `runNext` |
| ✓ 正确，确认 | 输出栏、步骤栏、步骤树的 ✓ | `confirmNode(nid)` |
| 所有句子：下一步 | 工具栏、左栏 | `runNextAll(w)` |
| ↻ 重跑这一步 | 输出栏 | `runNode(nid)` |
| 💬 加提示重跑（Tab）→ 带提示重跑（Enter） | 输出栏、步骤栏 | `runNode(nid, {hint})` |
| ✎ 直接修改 → 保存修改 | 输出栏、步骤栏 | `saveOutput(json)` → `set_output` |
| 步骤树的 ▶ | 步骤树 | `runNode(nid)`（只在没有待确认步骤时出现） |
| ↺（步骤树） | 步骤树 | `resetNode(nid)` → `reset` |
| ↻ 重新开始 | 步骤栏 | `startItem()` → `start` |
| 停止 | 工具栏 | `stop()`：取消正在等的模型请求 |

**快捷键**（`modes/raw/pane-work.js`；在输入框、文本框里打字时和对话框打开时不起作用）：
- **Enter**：有待确认的步骤，就确认并运行下一步；没有，就运行第一步 / 下一步。焦点在某个按钮或图里的框上时，Enter 照常按那个按钮。
- **Tab**：给待确认（或出错）的步骤打开「加提示重跑」，光标直接在提示框里。Shift+Tab 照常切换焦点。
- 提示框里：**Enter** 带提示重跑，**Shift+Enter** 换行，**Esc** 关掉；中文输入法选字时按的 Enter 不算。

- `runNext(i)` → `nextStep`：没开始就 `start`；`next_step` 给出要跑的一步，先选中它（输出栏能看到运行动画），再 `drive`；跑完选中它，状态栏提示检查输出。
- `runNextAll(w)`：这个阶段的所有项各跑一步。同时跑的项数不超过 registry 里这个阶段的 `parallel`；还有待确认步骤、已完成或要等前一阶段的项跳过。最后报告跑了几步、几句等确认。

### 6.2 `drive(w, i, nid)`：一步从开始到完成

```
py('step') ─┬─ kind: rule  → Python run(**inputs) 立即算出 → _finish → {done}
            ├─ kind: jev   → 生成器第一轮 → {need:'jev', state, questions, round}
            │     循环：页面 jev(state, questions) → py('answer', answers) → 下一轮 …
            │     生成器结束（StopIteration 的值就是 emit）→ _finish → {done}
            └─ kind: agent → 拼提示词 → {need:'llm', system, instructions, input, tools, emit}
                  页面 llm({role:'haiku', …, callTool: py('tool')}) → final_result 的对象
                  → py('complete', output) → 格式不对：{need:'llm', retry} 再答一次
                                            → 格式对：_finish → {done}
```

**`step()` 的关卡**：要跑的是 pending 步骤时，这一项如果有正在运行的步骤，或有跑完还没确认的步骤（出错的也算），就拒绝（`confirm step … first`）。重跑一个已完成的步骤不受这个限制，它会先 `reset` 自己和下面的步骤。开始跑时状态设为 `running`，直到完成或出错。

**kind: agent 的提示词**（照 SkillParseUMR `skill_callable.prompt_parts`）：
- system：`You are an expert annotator of Uniform Meaning Representation (UMR), following the UMR guidelines. Do exactly the one task you are given.`
- instructions：`# Output Format` + emit 字段列表 + skill.md 里 `## Input` 之前的部分（用输入值 `str.format` 填好）；
- input：skill.md 从 `## Input` 开始的部分，填好输入（`prompt_value`：字符串原样；`token_sent` 写成 `[1]该 [2]周 …`；document 的节点表写成 Markdown；其余写成 JSON）；页面「输入」页显示的就是这一段，渲染成 Markdown（jev、rule 的步骤按同样的写法列出每个值），下面可以展开原始 JSON；有提示时在最后加一行 `human提示：…`（英文 `Human hint: …`），并在 system 后面加一句：输入最后的 human 提示是人对这一步的纠正，务必遵循，和说明冲突时以提示为准。

**工具**：skill 自己的 `tools/`，然后 skillset 的 `tools/`，再然后上一层的 `tools/`（同名的只取第一个）。现在每个 agent skill 有四个：`propbank_lookup`（读合并后的 PropBank）、`search_annotations`、`search_guidelines`、`umr_specification`（后三个在 `web-procedures/tools/search.py`，源文件 `data/skillparse/web_tools/search.py`，见下表）。SkillParseUMR 的 `get_example` 去掉了，skill.md 里原来叫模型用它的两句换成了一段说明两个搜索工具的话。模型要调用工具时，页面 `py('tool')` 在 Python 里执行，结果文本交还模型；记录在这一步的「工具调用」里。需要 `RunContext` 的工具得到一个 `deps = {skill_dir, skill, doc_sentences}` 的替身（浏览器里没有 pydantic-ai）。

| 工具 | 参数 | 返回 |
|---|---|---|
| `search_annotations` | `language`（`zh` / `en`），`keywords`（词、概念 `have-org-role-91`、角色 `:ARG1-of`、属性 `:aspect state` 等，在句子和标注里任意位置匹配），`max_results`（默认 3，最多 10） | Markdown：先说一共匹配多少句、显示了几句，然后每句一节（`## k. 文档, sentence N`）：句子，再把这句在 .umr 里的整块（词、句级图、alignment、文档级标注）放在代码块里（只搜金标，不再有 `reference/example.md`）。命中关键词种类多的排前，再按命中次数、长度短的。正在标注的文档里的句子不返回（样例文档本身是金标），有被排除的会写一句说明 |
| `search_guidelines` | `keywords`，`max_results`（默认 3，最多 10） | Markdown：先说匹配多少段，然后每段一节，标题是它在指南里的位置（`Part 3-3. UMR attributes > Part 3-3-1. Aspect > …`），下面是原文（一节，长的节按段落切成约 3000 字一段，标 `(k/n)`）；原文里的小标题改成粗体，HTML 锚点改成例句编号，例子仍在代码块里。排序：命中关键词种类多的，标题里命中的，命中密度高的 |
| `umr_specification` | `chapter`（章号或章名的一部分），`keywords`，`max_results`（默认 5） | UMR 规范：`resources/specification/umr_specification.md`（规范速查表，第 1 章）和 `umr_schema.md`（UMR Schema 网站九章，`scripts/build_specification.py` 从网页转成：`#` 章、`##` 节、`###` 条目，表格的每一行一条，命名实体的层级从网站的三张图转写）。不带参数：各章的列表；只给章：整章，超过 30000 字时给条目表；给关键词：匹配的条目全文，没有就说没有 |

数据在 `data/skillparse/resources/`，启动时不加载（英文金标 24.7 MB）：第一次搜索时由 Python 用 Pyodide 的 `open_url` 从 `SP_BASE + "resources/…"` 取来并缓存（本地跑时先看 `$SP_RESOURCES`）。

**PropBank**（`propbank_lookup`，`data/skillparse/skills/tools/propbank.py`，jevlib 用的也是这一份）：数据是 `scripts/build_resources.py` 把 modular-parsing 的帧文件合并成的 `data/skillparse/resources/propbank/zh.json`（`chinese-propbank/*.xml`，24,521 个词条，6.0 MB）、`en.json`（`propbank-amr-frames-xml-2018-01-25/*.xml`，按 `<predicate>` 的 lemma 分，5.4 MB），每个 roleset 带全部角色和**全部例子**（中文例句由树库句法树的词拼成，*OP*、*T*-1、*pro* 这些空语类保留；英文例句原样，*trace* 保留），格式 `{lemma: [[roleset id, name, [[n, descr]], [[例子名, 例句, [[论元, 文字]], rel]]]]}`。启动时不加载，第一次查询时取来。工具返回 Markdown：每个词一节 `## 词`（找到的是变体就注明 found as），每个 roleset 一节 `### 吃-01 (名称)`，列出角色，再列每个例子（`Example 1: 例句`，下面每个论元一行，最后 `rel`）；查不到写 `Not in PropBank.`；超过 20 个、没查的词写在最后一行。页面「工具调用」页把同一段 Markdown 渲染出来给人看（工具调用的结果最多存 200,000 字）。jevlib（sent_type）读的是数据（`_rolesets`），不是 Markdown。

**工具模块只加载一次**（`_tools_in` 的 `_TOOL_MODULES`，按文件的路径、修改时间、大小）：每个 agent 步骤和每次工具调用都要找工具，以前每次都重新执行工具文件，模块里的缓存跟着丢掉，于是每次 `propbank_lookup` 都把整个 PropBank 重新解析一遍、每次搜索都把金标重新下载解析一遍。改过工具文件，修改时间变了，会重新加载。几份 `propbank.py`（jevlib 的、predicate 的、共用的）还共用同一份解析好的中文 PropBank（同步时打的补丁）。浏览器里实测（Pyodide）：

| 调用 | 以前 | 现在（第一次 → 之后） |
|---|---|---|
| propbank_lookup 中文 | 每次 120–200 ms | 170 ms → 2–3 ms |
| propbank_lookup 英文 | 每次 90–420 ms | 120 ms → 2 ms |
| search_annotations 中文 | 每次约 330 ms | 320 ms → 16 ms |
| search_annotations 英文 | 每次 1.8–2.6 s（重新下载解析 24.7 MB） | 2.4 s → 90 ms |
| search_guidelines | 每次约 50 ms | 40 ms → 4 ms |

**`llm()` 的循环**（`services/models/`）：
- 工具列表最后加一个 `final_result`，它的参数 schema 由 Python 按 skill 的 emit 生成（`bridge/prompts.py` 的 `emit_schema`），随 `{need: 'llm'}` 一起交给页面；答案回来后按同一份 emit 检查（`_check_emit`）。
- 每一轮 `tool_choice` 要求必须调用工具，最后一轮强制调用 `final_result`；最多 10 轮。
- 走哪条线路（`settings().via`，每家模型一项）：`auto` 有这家自己的 key 就直连，否则走 OpenRouter，直连被拒（400 / 401 / 403 / 404，或请求没到）时同一个模型改走 OpenRouter；`direct` 只直连；`openrouter` 只走 OpenRouter。
- OpenRouter：`/v1/chat/completions`，`Authorization: Bearer <key>`。
- OpenAI 自己的 API：`/v1/responses`（它的推理模型只在这里接受 function 工具）：工具是平铺的 `{type: 'function', name, parameters, strict: false}`，工具结果以 `function_call_output` 接着上一次回答（`previous_response_id`）送回。
- Anthropic：`/v1/messages`，`x-api-key`、`anthropic-version: 2023-06-01`、`anthropic-dangerous-direct-browser-access: true`；instructions 超过 2000 字时加 `cache_control`（提示词缓存）。
- 429 / 5xx 会重试，最多 4 次，退避最长 15 秒。

**`jev()`**（`services/models/jev.js`）：
- 把问题按每批 40 个，POST 到设置里选的地方：经 OpenRouter（`https://openrouter.ai/api/v1/systemone`，模型 `typesafe/jev-1.13`，默认）或 TypeSafe 直连（`https://api.typesafe.ai/v1/systemone`，`jev-1.13`），请求体 `{model, state, questions}`；
- 每个答案标上 `by: 'jev'`，同样的 state + 问题会用缓存；
- 有提示时，提示放进 state 的 `human提示（务必遵循）` 字段（英文 `Human hint (must be followed)`）。

**`_finish()`**：
1. `_check_emit`：字段要齐、类型要对、取值在列表里（见第 11 节）；
2. 存 `output` 和 `stored`（registry 的 `store` 字段）；
3. 执行 dispatcher 规则：每条命中的规则都执行，`each` 展开成多个子步骤，子步骤的输入和 edge 由规则里的表达式算出；
4. `_make` 建子步骤（pending）：深度超过 `max_depth`、步数超过 `max_nodes`、或和某个上层步骤 skill 与输入都一样的，不建，记在 `dropped`；
5. 标记后面的阶段里受影响的项为过时（stale）。

**`drive` 结束后**：`changed()` 让拼好的 .umr 和图的缓存失效，并安排一次自动暂存。

### 6.3 并发和运行动画

- **并发**：每个模型请求（Jev 一轮、一次 Haiku 调用）都要先拿到一个名额（`withSlot`），同时最多 ⚙「同时运行的步数」个（默认 6）。
- **运行中的状态**：`drive` 等模型时，把这一步记在 `S.live`（`"wave|item|node"` → 模型、轮次、开始时间）。界面上：
  - 步骤树里那一行转圈并闪动；
  - 左栏那一句的圆点闪动；
  - 输出栏显示谁在回答和已用秒数；
  - 工具栏状态前有转圈（`body.busy`）。

### 6.4 一步的数据（`node`）

| 字段 | 含义 |
|---|---|
| `id` | 在树里的路径，根是 `0`，子步骤 `0.0`、`0.1` … |
| `skill`, `input`, `parent`, `edge`, `depth` | 哪个 skill、输入、父步骤、它在父步骤里填哪个占位或角色、深度 |
| `status` | `pending` → `running` → `ok` / `error` |
| `output`, `stored`, `machine_output` | 输出、registry 要保存的字段、模型原来的输出（人改过之后用来比较） |
| `confirmed`, `human`, `loaded`, `hint` | 已确认、人工写的、从文件载入的、带的提示 |
| `rounds`, `prompt`, `tool_calls`, `problems`, `retried` | Jev 每一轮、发给模型的提示词、工具调用、第一次不合格的原因 |
| `children`, `dropped`, `rules` | 建出的子步骤、没建的子步骤和原因、命中的 dispatcher 规则 |

一个 episode：`{index, context, nodes, error, stale, missing}`。

---


### 步骤编号和 outside（web 改过）

**编号**：sent_type 的一步是 `<n>B`，它判断完类型后派生出的那一步用 `<n>`：整句的 sent_type 是 `0B`，它派生的 predicate 是 `0`，这个 predicate 的占位是 `0.0B`、`0.1B`，它们派生的步骤是 `0.0`、`0.1`。原来的 `0.0.1.0.2.0.0.0` 现在是 `0.1.2.0`。sent_type 判断成 stop 的叶子本身就是节点，叫 `<n>`（步骤树里也这样显示）。outside 的虚拟节点是 `<步骤>.<k>A`。排序：`0B` < `0` < `0.0B` < `0.0` < `0.0A`（`node_key`；同步时也给 output handler 的 `_key` 和文档级引用的正则打了补丁）。浏览器里按旧编号暂存的工作，恢复时自动换成新编号（`_renumber_old`，document 的引用一起换）。

**已有节点表**：predicate、np_phrase、special_entity（emit 里有 `outside` 的 agent skill）的输入最后加一张表 `Nodes of this sentence so far`：这句话里除了这一步以外的每个节点，`node`（编号）、`text`（full span）、`concept`；还没建的占位也列出来，concept 写 `(not built yet)`（`_known`）。这张表存在这一步的 `known` 里，训练数据里是 `sentence_nodes`。

**outside**：每一项写它指的节点编号，不再写 span：predicate `{role, node, text}`，np_phrase / special_entity `{var, node, text}`（`at` 去掉了，它原来只给已经删掉的 coverage 用）。编号不在表里，当作答案不合格，带着错误让模型重答一次（`_check_outside`）。写 .umr 时，每一项接到它指的那个节点上（`merges`）；没有 node 的项（从 .umr 载入的、以前的工作）仍按 span 接。sent_type 不再输出 outside（registry 里 emit 和 store 都去掉了）。

### 文档级：modal、temporal、coref 三步（web 改过）

document 这个阶段每句三个并列的步骤，互不依赖：registry 里这个阶段的 `start` 是一个列表 `[modal, temporal, coref]`（`registry.py` 允许一个阶段有几个起点），每个起点自己是一棵树的第一步，编号 1、2、3（只有一个起点的波仍是 0）。1 是 `modal`（`kind: rule`，`modal/modal.py`，不调模型），2、3 是 `temporal`、`coref` 两个 agent 步骤；三步的输入一样（前五句和这一句的节点表），改其中一步不会碰另外两步。以前存下的进度（modal 0 下挂 temporal 0.0、coref 0.1）恢复时自动改成 1、2、3（`_side_by_side`）。`temporal`、`coref` 是本站自己写的 skill（`data/skillparse/web_skills/<lang>/temporal`、`coref`，同步时复制进 `web-procedures/<lang>/`，原来的 `document/` 不再用）：由原来 `document/skill.md` 的 temporal、coref 两节精简、按主题重排而来（中文 temporal 9.2 KB → 6.0 KB，coref 5.7 KB → 4.0 KB），规则内容保留；开头写明两条要求：**写全**（temporal：这一句的每个事件和时间表达都有且只有一个父节点；coref：这一句里每个提到过的东西都连到最近的前一次提及），**只管这一句**（target 一定是这一句的节点，source 是这一句、前面几句的节点或常量）。写 .umr 时三步的 relations 合在一起交给 output handler（`_worktree_out`）。

**modal 规则**（`modal/modal.py`）：照 UMR 标注工具（umr-tool.cs.brandeis.edu，jinzhao3611/umr-annotation-tool 的 `modal_converter.py`，依据 "UMR Simplified Modal Annotation to Modal Dependency Structure"）的转换规则，只是不读整句图，而读节点表里 predicate 那一行的 `modstr` 和 `roles`（`_roles`：quote、purpose、condition、modal-predicate，以及 ARG0 / actor / experiencer / causer）。E、M、S、C 是事件，E′ 等是它们的 modstr（没有就是 unspecified）：

| 句级标注 | 文档级 modal |
|---|---|
| 只有 modstr | `(author :E′ E)`（output handler 本来就写，连同 `(root :modal author)`） |
| E `:quote` S（E 是 S 转述的内容） | `(author :S′ S)`、`(author :S′ X)`、`(X :E′ E)`，X 是 S 的 ARG0 / actor / experiencer / causer |
| E `:modal-predicate` M | `(author :E′ X)`、`(X :full-affirmative M)`、`(M :unspecified E)`，X 是情态动词 M 的施事（工具取的是 E 的，指南的例子是 M 的） |
| M `:purpose` E | `(author :M′ M)`；M 有施事 X：`(author :E′ X)`、`(X :partial-affirmative purpose)`，否则 `(author :partial-affirmative purpose)`；再 `(purpose :full-affirmative E)` |
| M `:condition` C | `(author :neutral-affirmative have-condition)`、`(have-condition :C′ C)`、`(have-condition :M′ M)` |

找不到 conceiver（「据报道」这类没写转述者的）：工具退回到 author，指南第 1 部分 "Pope … was charged with spying" 的例子用一个空的 conceiver（`NULL_CHARGER`）；这里照指南写 `null-conceiver`（工具里给空 conceiver 起的名字）。没有 modstr 的节点（实体、名词短语里的事件、同位语的 identity-91）不写 modal。

用金标 0001、0003、0022 试（句级图用金标载入的，modal 换成规则的，按概念比）：金标 353 / 145 / 49 条，规则漏 178 / 32 / 8、多 84 / 6 / 1。差别多半是金标自己的写法：给实体也写 `(author :full-affirmative 实体)`；转述内容的 conceiver 有时取内容事件自己的 ARG0（0001 第 15 句）；没写转述者时写 author。

**引用和变量名**：片段里的变量是模型在那一步自己起的名字，只在那一步里有效；同一步里每个变量只能指一个节点、占位或 outside 项，重了就当答案不合格让模型重答（`_check_fragment`）。三步的 source、target 都用节点编号 `"<句号>:<节点编号>[/片段里的变量]"`（如 `3:0.1`、`3:0.1/s3x2`），不是 .umr 的变量。.umr 的变量是 output handler 拼图时统一重新起的：每个节点 `s<句号><概念的第一个英文字母>`，没有英文字母的用 `x`，同一句里已经有了就加 2、3……（`_SentenceGraph._var`，用一个集合记住这一句用过的名字），所以不会重名；不同句的句号不同，也不会撞。文档级的引用在这之后翻译：编号 → 那一步的头节点（合并过的节点 → 合并到的那个），`/变量` → 那一步片段里的那个节点；指不到的关系不写进去。

### 乌兹别克语流程（`web-uz`）

乌兹别克语流程（`skills/uz`）以英文流程为底（registry、sent_type 和它的 jevlib，两个阶段、modal 规则都一样），换上乌兹别克语的 skill.md（`data/skillparse/skills/uz/`：discourse、predicate、np_phrase、special_entity、temporal、coref，以英文版为底，加上中文版里不限于中文的规则，改成乌兹别克语的写法），jevlib 也改过：Jev 看到的语言是 Uzbek，加上乌兹别克语的虚词表（连词、后置词、语气词）和代词（各个格的形式）。

- **没有 PropBank**：照 UMR 指南 Part 3-2-1-1（Stage 0），动词概念用词干、不带义项号（`ochdi` → `och`），参与者用通用角色（`actor`、`undergoer`、`theme`、`recipient`、`experiencer` 等）；抽象概念（`identity-91`、`have-org-role-92`…）照旧用编号角色；`frame` 写 `{}`。
- **没有金标**：`propbank_lookup` 对乌兹别克语回答 "There is no PropBank for this language"，`search_annotations` 回答 "There is no gold data for 'uz'"；`search_guidelines` 照常能用。
- **文档的语言**：`.umr` 开头写 `# :: lang uz`（`doc_lang` 先看这一行，没有就是有汉字为中文、否则英文）。导入框（和从 GitHub 打开的框）有「文档的语言」一块：`guess_lang(text)` 从文本识别（汉字 → 中文；乌兹别克语的常用词、oʻ gʻ 的写法、西里尔的 ў қ ғ ҳ → 乌兹别克语；否则英文；`sure` 为假时界面提示拿不准），醒目地显示出来让人确认或改选，导入时写这一行；按行导入时把标点切成单独的词，词里的 `'`、`ʻ`、连字符保留（`O'zbekiston`、`2023-yil`）。
- **词目用乌兹别克语**：`umr_generate`、`predicate`、`np_phrase` 的 skill.md 都写明概念是句子里那个乌兹别克语词自己的词干，不翻译、不用英文词目或英文 PropBank 框架（`kitob` 不是 `book`，`bor` 不是 `go-02`）；英文只用在 UMR 自己规定的地方（抽象概念、命名实体类型、角色名、属性值）。
- **没有样例文档**：网站不带任何文档；测试用的三篇在 `docs/verification/samples/`（`serve.py` 只在跑浏览器测试时把它们当成网站带的）。

### generate 阶段：一次生成整句（`generate`，web）

每套流程（中文、英文、乌兹别克语）最前面多了一个阶段 `generate`，每句一个 episode，按顺序（`parallel: 1`：每句要看前面五句生成的结果）。它是可选的：文档打开时停在这个阶段（generate 阶段）；不用它也可以，切到 sentence 这个阶段照原来一步步标。恢复暂存的进度时回到上次所在的那一个阶段。

**乌兹别克语先分词**：`web-uz` 的 generate 这个阶段第一步是规则 `tokenizer`（`skills/uz/tokenizer/tokenizer.py`，左栏可改），不只按空格切：标点、词首词尾的引号单独成 token，小数（3,5）不拆；oʻ、gʻ 和 tutuq belgisi（ʼ）留在词里（不管打的是 ' ʻ ʼ ‘ ’ ` 哪一个）；数字和词用连字符连着的拆成三个（2023-yil → 2023 | - | yil）；连字符连着的语气词单独成 token（kecha-yu → kecha | -yu；u、yu、chi、ku、mi、da、oq、yoq、gina…）；问号前写在词尾的 mi 拆开（kelasizmi? → kelasiz | mi | ?）；词与词用连字符连成的复合词（ota-ona）和词尾后缀不拆（token 是词，不是语素）。句子去掉空格后的每个字符都恰好在一个 token 里，bridge 会检查。确认后这些 token 就是这一句的 token（convert 检查对齐时也按它数，`_inputs` 给 convert 的是这一句当前的 token；`_set_tokens`：后面各步的 span 按它数，导出的 Words: 也是它；保存的进度恢复时重新给这一句），后面的波标成过期。`umr_generate` 从它拿带编号的 token（输入 `tokens`；这个阶段的 context 不再有 token_sent）。

1. **`umr_generate`**（agent，`skills/<lang>/umr_generate/skill.md`）：一次写出这一句的句级图（penman）、每个节点的对齐（`{变量: [首, 尾]}`，页面的 token 编号）和文档级标注（`(s<N>s0 / sentence :temporal … :modal … :coref …)`）。输入是句子、token、句号，以及前面所有已有图的句子现在的图和文档级标注（`before`，由 `_before` 给出，改过的也算；registry 里的窗口只管先后顺序）。变量以 `s<句号>` 开头，文档级标注用前几句图里的变量名指它们的节点。**模型单独设置**：角色 `generate`，默认 GPT-6.1 Sol（OpenRouter `openai/gpt-6.1-sol`），也可以换成 Opus 5.5；在 generate 这个阶段时，工具栏的「模型」就是这个阶段的模型。
2. **`convert`**（规则，`skills/shared/convert/convert.py`）：用 penman 解析图（解析不了、一个变量两个概念、span 超出句子就算出错，让人带提示重跑 umr_generate），检查对齐和文档级标注，`problems` 里列出能载入但可疑的地方。确认它之后，网页（`RegistryEngine._apply_generated` → `umr_load.load_generated`）把它载入 sentence、document 两个阶段：和载入 .umr 文件的同一套办法，每一步标「生成」（算已确认，`origin: generated`）；这一句在这两个阶段原来的步骤会被替换。文档级标注里的变量换成 document 这个阶段的节点名，和它的节点表一样：一步的第一个节点是 `句号:步骤`（`2:0.1`），片段里的其他节点是 `句号:步骤/变量`。前面各句的变量从它们现在的图里查（`node_refs`：不管是生成的、载入的还是一步步标的）；查不到的变量原样留下，并在 convert 的结果里列出来。

**模拟的工具调用**：没有模型跑过的步骤（generate 阶段生成的、从 `.umr` 载入的、右栏改图之后重新拆出来的，都经过 `umr_load` 的 `Loader`，都标了 `loaded`），凡是输出里有带义项号的概念，页面都替它调一次 `propbank_lookup`，在这一步的「工具调用」里显示，标「替这一步模拟的调用」（`_simulated_tools`）。这些调用不存下来：每次看这一步时按它现在的输出算（`node`），所以人改了输出，查的词也跟着变；重跑之后这一步是模型跑的，显示的就是模型自己的调用。

**生成整篇**：generate 这个阶段的运行栏有「▶▶ 生成整篇」（`generateAll`）：每一句依次生成、转换，跑完的步骤直接确认；遇到出错的步骤就停在那一句。

**右栏按 registry 的 `user_panel` 配置**：`registry.yaml` 顶层多了一段 `user_panel`（`registry.py` 允许这个键；流程本身不读它），不属于任何一个阶段。每一项写法和 skills 一样（`path`、`kind`、`input`、`emit`），另外可以有 `title`（右栏这一栏的标题）、`role`（用哪个模型角色）、`review`（人审核后执行的 skill）、`modes`（反思的几种方式）。bridge 用 `registry.py` 自己的 `_build_skills` 检查并建好这些 skill（`_load_panel`）；左栏 skill 列表下面有一块「右栏（user_panel）」，三个 skill 的文件都能打开、修改、存新版本。现在有三项：

- `local_change`（agent，`role: generate`）：「改这一句的图」。
- `apply_change`（rule，`apply_change/apply_change.py`）：local_change 的 `review`，执行勾选的改动。
- `reflect`（agent，`role: reflect`）：「反思这一步」的三种方式（`modes`），system 是 `reflect/skill.md`（原来写在 `reflect.js` 里，现在只是没有 user_panel 的流程的后备）。

**改这一句的图**（`local_change`）：人在右栏写评论（可以用 UMR 变量名、词、步骤编号，也可以说分支图里的节点），点「提出改动」。

1. 上下文由 registry 里这一项的 `input` 决定，bridge 的 `panel_values` 提供可选的值：`sentence`（句子）、`tokens`（每个 token 带编号）、`tree`（在建或完整的步骤树：每一步的编号、skill、状态、那段话、写了哪些节点（用 UMR 变量）、边、属性、aspect/modstr/polarity、占位交给哪一步、outside 指向哪一步）、`variables`（当前 penman 图的变量 ↔ 步骤对照表：变量、概念、哪一步、那一步的 skill、它在那一步里的变量、对应的字；还没跑的占位会注明）、`comment`（评论），另外还有 `graph`（penman）、`lang`、`index`。默认用前五个，按 `local_change/skill.md` 的 `## Input` 填进去。
2. 开头不塞任何一步的 skill：模型有 `call_skill(skill)` 这个工具（和其他工具一样：模型发出调用，网页交给 bridge 执行，结果作为工具结果交回，模型看了再接着做，直到交回最终答案）（`local_change/tools/call_skill.py`，bridge 的 `skill_guide`），需要哪种节点的写法就查哪个 skill（agent 返回它的 skill.md、输入和输出字段；rule、jev 返回代码说明）；也有 propbank_lookup、search_annotations、search_guidelines。
3. 模型交回 `changes`（按顺序的一组改动）和 `summary`。改动有六种：`add_node`（新变量名 n1…、概念、span、挂在哪个节点下、角色，可以用 `ARG0-of` 这样的反向角色）、`delete_node`、`rename_node`（改概念）、`add_relation`、`delete_relation`、`set_attribute`（aspect、modstr、polarity、refer-number、op1…，value 为 null 就删掉）。skill.md 要求新节点一次写到叶子（命名实体连 name 和 op、事件连 aspect 和 modstr），不留给后面的步骤。不再用代码去找该改哪一步，也不会一个变量调一次。
4. 审核：bridge 先用 review skill 在当前图上试一遍（`preview_changes`，不改任何东西），中间栏的 UMR 文本页和图页换成预览：绿色是新增，红色划掉是删除（显示在原来的位置），橙色是修改（旧值划掉）；谓词的 `:modstr` 只在改了的地方显示。右栏列出每条改动和理由，可以勾选、取消，预览跟着变；用不上的改动（变量不存在、关系已经有了）会注明原因，因此挂不住的节点也会提示。
5. 「执行勾选的 N 条」→ `apply_changes`：`apply_change` 把改动用到这一句的图上（penman，谓词的 modstr 写成 `:modstr`），新节点得到 `s<句号><概念首字母>[k]` 的变量名（不会用这句图里用过的名字），挂不住的节点去掉。然后 bridge 像载入 .umr 那样把新图拆回步骤（`umr_load.Loader`，一直拆到 stop 叶子，不用再去左边点新增）。拆的时候先把原来的图也按同样的方式拆一遍做比较：输出、输入、子步骤都没变的步骤，原样保留（它的提示词、回答、确认、工具调用；还没跑的步骤仍是没跑）；变了的步骤标成「右栏的改动执行后重新拆出来的」。文档级关系按变量跟着节点走到新的步骤编号，节点没了的关系一起去掉；document 这个阶段标成过期。

**UMR 文本页**：每个变量都是链接，点它选中写它的那一步，仍留在 UMR 文本页（选中的那一步的变量会标出来）。

**输入与提示词**：agent 步骤的「输入」和「提示词」合成一页：先是模型拿到的输入（Markdown），下面折叠着 system、说明（skill.md）和原始的值；局部修改时还有这次实际发出的整段输入。jev、规则的步骤仍是「输入」页。

**工具调用页**：除了模型的调用和模拟的调用，下面可以自己选一个工具、填 JSON 参数调用（标「人工调用」，`tool(..., manual=True)`），结果和模型看到的一样渲染出来。

## 7. 流程（registry）：sentence 和 document 两个阶段

流程在 `skills/shared/registry.yaml`（中文、英文共用）和 `skills/uz/registry.yaml`，结构一样。

| 阶段 | for_each | 起点 | 读什么 |
|---|---|---|---|
| sentence | 每一句 | `sent_type`（输入整句） | 这一句的文本和 token |
| document | 每一句 | 三步并列：1 `modal`（规则）、2 `temporal`、3 `coref` | 前 5 句和这一句，每句一张节点表（`sentences`，由 sentence 这个阶段的树生成，要都完成并确认） |

sentence 这个阶段里的流向（dispatcher）：

```
sent_type ─┬─ discourse ──┬─ relation 不是 none：每个 part → sent_type
           │              └─ relation 是 none：整段 → predicate
           ├─ predicate ──── 每个 open（占位）→ sent_type
           ├─ np_phrase ──── 每个 open → sent_type
           ├─ special_entity ─ 每个 open → sent_type
           └─ stop（叶子，自带一个小图片段）
```

| skill | kind | 交给谁 | 文件 |
|---|---|---|---|
| sent_type | jev | Jev（封闭问题，由 Python 规则出题、组装） | `sent_type/sent_type.py`、`prompts.yaml`、共用 `jevlib.py` |
| discourse | agent | Haiku | `discourse/skill.md` |
| predicate | agent | Haiku（可查 PropBank） | `predicate/skill.md` |
| np_phrase | agent | Haiku（可查 PropBank） | `np_phrase/…` |
| special_entity | agent | Haiku | `special_entity/…` |
| modal | rule | 程序 | `modal/modal.py` |
| temporal | agent | Haiku | `temporal/skill.md`（本站写的） |
| coref | agent | Haiku | `coref/skill.md`（本站写的） |

写在一块外面的参与者（如「Pope wanted to leave」里 leave 的主语）只写在那一步输出的 `outside` 里，不再单独起步骤，写 `.umr` 时按 span 接上（第 8 节）。

---

## 8. 写 `.umr`、画图

`render(auto_align)`（导出 .umr、「UMR 文本」标签、AI 栏都用它）：

1. `_assembled()` 把每一句的步骤（sentence 这个阶段，原样）和这一句的文档级关系（document 这个阶段已完成的 modal、temporal、coref 三步的 `relations`）交给 `engine/umroutputhandler.py` 的 `assemble(doc, steps, relations)`，每句得到图、对齐、文档级标注和 `provenance`。
2. `assemble` 怎么拼一句：
   - 把每一步的图片段拼成整句的图，变量改名为 `s<句号><字母>`；占位由填它的那一步的中心节点顶上；
   - span 一样、概念也一样的两个节点是同一个（`same_nodes`）：后出现的并进先出现的，但不会并进自己的上层，后一个在图里是指向前一个的重入边。这里的节点指写概念的步骤：predicate、np_phrase、special_entity、sent_type 叶子；span 是这一步输入的 span；
   - `outside` 里的每一项用 `node` 指出它是这一句的哪个节点，那个节点的中心节点接到这一步上，也是重入边：predicate 的按 `role` 挂在事件上，其他 skill 的顶上片段里的那个变量；指的节点已经并进别的节点时，接到那个节点上；
   - predicate 的 polarity 写成属性，modal strength 移到文档级；
   - 写对齐（span → `a-b`），写文档级的 temporal / modal / coref（关系里的 `3:0.1`、`3:0.1/x` 换成变量）。
3. **对齐什么时候定**：一句话整句到位时（`umr_load` 载入文件、generate 阶段 / 整篇生成、改图后重拆），`Output.settle_alignment(i)` 把「没有对齐、而概念就写在句子里」的节点当场对上，存在那一步的节点上（`found`，和 `span` 并列；`span` 仍是 `[0, 0]`，所以「同概念同位置算一个节点」的合并不受影响），并给这一句的 episode 记上 `aligned`。之后这一句不再猜：改图重拆时原来找到的放回去（`keep`），只有新加的节点再找一次（`only`），被明确改过对齐或清空的节点不放回。图里这类节点带 `auto` 和 `settled`。60 篇金标文档的导出和改之前逐字相同（1,569 处对齐现在存在步骤里）。
   **词有重复时找哪一处**（`umroutputhandler._fill_alignments`）：只出现一次的词先定；出现多次的，在还没被占用的几处里取离它图上相邻节点的词最近的一处，先比它自己的子节点（按图的写法），再比父节点；相邻节点里已经有位置的最多的那个变量先定。相邻节点都没有位置时取第一处没被占用的。英文金标（人工对齐）上把已有对齐抹掉重猜：重复词 84 处，原来「第一处没被占用的」对 64 处（76%），现在 73 处（87%）；只出现一次的词 94.7%，不变。中文金标不能用来评这一条：它的重复词 95%（1,602 处里 1,526 处）对在第一次出现的位置，包括两个节点对同一个字的情况，是当初自动对齐留下的。改规则后 60 篇金标文档的导出只有 23 行对齐不同，都是重复词。
   图里这类节点（`auto`）如果它的词在句子里有不止一处，带 `places`（`[[first, last], …]`，按概念找到的和按现在对着的字找到的合在一起），`sentence_flags` 列一条 `guessed`。专家模式点它弹出几处让人选（`edit.js` 的 `pickPlace`），选了就是 `set_span`：写成它自己的对齐，不再是猜的。
   一步一步标出来的句子没有「整句到位」的时刻，仍然是 `auto_align`（导出时默认开）在这一步做（`fill_alignments`）：对齐是 `0-0`、而概念在句子里出现的变量，补上那几个字的位置；抽象概念、名字、实体类型保持 `0-0`。补了哪些记在每句的 `added` 里。
4. 每句还带着 `provenance`：每个变量是哪一步写的。点图里的框跳到那一步就靠它。
5. `umr_blocks(doc, parts)` 把每句写成文件里的一块，连起来就是 `.umr`。

`graph(i)`：直接用第 i 句的那一份（图、对齐、文档级关系、provenance），图用 penman 解成节点、边、属性，交给 `graph-view.js` 画 SVG。重入画虚线，当前步骤写的框高亮，悬停显示对齐的字。

51 句、约 1800 步的文档约 1.5 MB。

**`restore(state)`**：
- 存的时候还在跑的步骤回到 pending；
- registry 里已经没有的 skill（registry 可以改）的步骤去掉；
- 暂存的格式有版本号（`SNAPSHOT`，页面的 `WORK_VERSION`）：版本不同的暂存不恢复，打开文档时直接丢掉；
- 按阶段顺序重算每项的上下文和第一步输入。

**其他保存在浏览器里的东西**

小的在 localStorage（一共只有约 5 MB），页面用到的每个键都列在 `js/infra/local.js` 的 `KEYS` 里：

| 键 | 内容 |
|---|---|
| `annotator_secrets` | API key、GitHub token |
| `skillparse_settings_v4` | 模型、服务商（包括工具栏菜单的选择）、Jev 设置、并发数 |
| `skillparse_lang` · `skillparse_mode` · `skillparse_folded` | 界面语言、模式、折叠起来的栏 |
| `skillparse_last` | 上次打开的文档 |
| `skillparse_time` · `skillparse_reviewed` | 计时；专家模式里看过的句子 |
| `skillparse_generate_rate` · `skillparse_last_error` | 各模型生成一句大约几秒；最近一次整篇生成失败的记录 |
| `skillparse_github_docs` · `skillparse_github_last` | 每篇文档来自仓库的哪个文件；上次用的仓库 |

会一直变大的在 IndexedDB（`js/infra/db.js`）：

| 库 · 表 | 键 | 内容 |
|---|---|---|
| `skillparse` · `work` | `<流程>\|<文档>` | 暂存的工作（上面的快照） |
| `skillparse` · `imports` | `<文档>` | 导入过的文档 |
| `skillparse-kept` · `kept` | `files:<流程>` | 改过的 skill 文件，每次保存一个版本 |
| `skillparse-kept` · `kept` | `moderation:<文档>` | 审定：取下来的每位标注者的整份标注、每句的决定、模型的看法 |

`kept` 里的值页面随时要读，所以启动时读进内存（`loadKept()`），改的时候写回去。早先这两样存在 localStorage（`skillparse_files:<流程>`、`skillparse_moderation`），每次重画都要整个读出来解析一遍，而且迟早把 5 MB 占满（满了以后写不进去，也不报错）；页面启动时把它们搬到 IndexedDB，搬好后从 localStorage 删掉。

这些都只在这个浏览器里，不上传。

---

### 10.1 计时（`js/components/timer.js`）

工具栏右边「⏱」显示左边选中的这一句在当前这个阶段上花的时间。只在页面在前台时计时（`visibilityState` 是 visible，且 `document.hasFocus()`），每秒加到选中的 (阶段, 句子) 上；电脑睡眠这类长间隔最多算 5 秒。按「⏱」打开菜单：每句一行，每一个阶段一列，加合计，当前句标出来；可以清零这篇文档的计时。计时存在这个浏览器的 localStorage（`skillparse_time`：`{"<流程>|<文档>": {"<wave>": {"<句子序号>": 毫秒}}}`），每 10 秒和离开页面时写一次。

## 11. 检查

**输出格式**（`_check_emit`，对应 SkillParseUMR 用 pydantic 按 emit 生成数据模型的校验）：

| skill | 检查 | 不合格 |
|---|---|---|
| sent_type | `type` ∈ {discourse, predicate, np_phrase, special_entity, stop}；`graph` 是对象；`outside` 是列表 | 规则代码算出的，直接出错 |
| discourse | `relation` 是字符串（不查取值）；`parts` 是列表 | 发回模型重答一次，再错就出错 |
| predicate | `graph`、`frame` 是对象；`open`、`outside`、`alignment` 是列表；`aspect` ∈ 27 个值；`modstr` ∈ 6 个值；`polarity` ∈ {positive, negative} | 同上 |
| np_phrase、special_entity | `graph` 是对象；`open`、`outside`、`alignment` 是列表 | 同上 |
| modal、temporal、coref | `relations` 是列表 | 同上 |

只查字段和类型，不查列表里每一项的内容。

**其他检查**：

| 什么时候 | 检查 | 不合格 |
|---|---|---|
| Jev 回答时 | 每个问题都有答案 | 这一步出错 |
| 模型调用工具时 | 工具存在；工具没报错 | 错误信息作为工具结果交还模型 |
| 建子步骤时 | 深度不超过 12、一句不超过 200 步、不和上层步骤重复 | 不建，列在「没有建的子节点」 |
| 写 .umr 时 | 边指向不存在的变量、占位没人填、概念有特殊字符、节点没连到根、outside 找不到节点、文档级关系指向不存在的节点 | 分别是：丢掉这条边（像常量的当属性）、用占位原文当节点、换成 `-`、用 `:mod` 挂到根、丢掉这条重入、丢掉这条关系 |

---

## 12. 改 skill 和反思（右栏 AI、编辑器）

- **直接改 skill**（方式 1）：
  - Skill 栏点文件 → `openEditor`：`.md` 默认显示渲染后的 Markdown，「编辑原文」是可保存的文本；
  - 保存时 `write_file`（Python 文件先编译检查），同时在 `services/skill-files.js` 记一个版本；
  - 可以看版本 diff、恢复某个版本、回到原始版本（从服务器重新取）。
- **改输出，让 AI 找原因**（方式 2）：先「✎ 直接修改」保存人工结果，再点「找出 skill 的问题」。
- **说哪里错了，让 AI 改**（方式 3）：在右栏写一句话。
- **AI 自查**：不给反馈，让 AI 自己看这一步。

方式 2、方式 3 和 AI 自查的调用都一样：
- `reflect()`（`reflect.js`）以 `reflect` 角色（默认 Sonnet）调 `llm`，提示里有这一步的输入、输出、上下文、人工结果或说明、skill 的文件（jev skill 加上 `jevlib.py`）和整句的 .umr；
- 回答 `{diagnosis, layer, edits: [{file, op: modify|add|delete, find, replace, why}]}`；
- 勾选后「应用」→ `applyToFiles`：每条 `find` 必须在文件里正好出现一次；Python 编译不过就整个文件撤回；成功的存成一个新版本；
- 「重跑这一步验证」：`runNode` 后比较新输出和人工结果。

---

## 13. 设置和模型

**工具栏的「模型」菜单**：选模型，从下一步起生效。在 generate 阶段选的是整句生成（和右栏「改这一句的图」）用的模型，其他阶段选的是 agent 步骤（discourse、predicate、np_phrase、special_entity、temporal、coref）用的模型；sent_type 仍然问 Jev。菜单按厂家分组，各自从便宜到强：

| 选项 | 直连名 | OpenRouter |
|---|---|---|
| Haiku 5.5（agent 步骤默认） | Anthropic `claude-haiku-5-5` | `anthropic/claude-haiku-5.5` |
| Sonnet 5.5（反思默认） | Anthropic `claude-sonnet-5-5` | `anthropic/claude-sonnet-5.5` |
| Opus 5.5 | Anthropic `claude-opus-5-5` | `anthropic/claude-opus-5.5` |
| Fable 5.1 | Anthropic `claude-fable-5-1` | `anthropic/claude-fable-5.1` |
| GPT-6 Luna | OpenAI `gpt-6-luna` | `openai/gpt-6-luna` |
| GPT-6.1 Terra | OpenAI `gpt-6.1-terra` | `openai/gpt-6.1-terra` |
| GPT-6.1 Sol（generate 阶段默认） | OpenAI `gpt-6.1-sol` | `openai/gpt-6.1-sol` |
| GPT-6.2 Sol | OpenAI `gpt-6.2-sol` | `openai/gpt-6.2-sol` |
| GPT-6 Astra | OpenAI `gpt-6-astra` | `openai/gpt-6-astra` |

- **走哪个服务是自动的**（`route`）：设置里只存选了哪个模型（`roles.<角色>.choice`）。调用时看填了哪些 key：模型自家的 key（Anthropic、OpenAI）在就直连，否则经 OpenRouter；都没有就报错，菜单里这个模型标「没有能用的 key」。直连出错（请求发不出去，比如网络拦了 api.openai.com；或 401/403/404）而又有 OpenRouter key 时，这次调用改经 OpenRouter 重来；发不出去的那个服务在这次打开页面里记为不通，后面的调用直接走 OpenRouter。以前存的设置（服务商 + 模型名）读的时候换成对应的模型。
- **记录**：每一步记下生成它的模型（`node.model`，服务那边的名字），输出栏显示「这一步由 X 生成」。
- **Sonnet 5.5、Opus 5.5、Fable 5.1 的请求差别**：
  - 这三个模型不接受强制调用工具（`tool_choice` 的 any / tool，OpenAI 写法的 `required`）。对它们改用 `auto`，在 system 里要求用 `final_result` 作答；如果第一次用文字回答，会提醒一次。
  - 直连 Anthropic 时，加上服务器端拒答回退：请求头 `anthropic-beta: server-side-fallback-2026-07-01`，请求体 `fallbacks: "default"`。
  - 模型拒答（`stop_reason: "refusal"`，或 OpenAI 写法的 `content_filter`）时，这一步出错并写明原因。

⚙ 设置（`openSettings`）分四块，每块都能折叠：

| 块 | 内容 |
|---|---|
| API key | OpenRouter、Anthropic、OpenAI、TypeSafe（Jev）各一个，只存在这个浏览器 |
| 模型 | 不用选：列出 agent 步骤、generate 阶段、反思现在用的模型和走的服务（按上面正在填的 key 即时更新），以及所有模型现在能不能用 |
| Jev | TypeSafe 直连（`https://api.typesafe.ai/v1/systemone`，`jev-1.13`，TypeSafe key）或经 OpenRouter（`https://openrouter.ai/api/v1/systemone`，`typesafe/jev-1.13`，OpenRouter key），默认 OpenRouter |
| 其他 | 同时运行的步数（默认 6） |

**页面发出的外部请求**：

| 地址 | 什么时候 |
|---|---|
| `cdn.jsdelivr.net/pyodide/v0.26.4/full/…` | 启动时下载 Python（之后浏览器会缓存） |
| `openrouter.ai/api/v1/chat/completions` | 用 OpenRouter key 跑 Haiku 或反思 |
| `openrouter.ai/api/v1/systemone` | sent_type 问 Jev |
| `api.anthropic.com/v1/messages` | 用 Anthropic key 跑 Haiku 或反思 |
| `api.openai.com/v1/chat/completions` | 选了 OpenAI 时 |

---

## 14. 几种模式（`modes.js`）

顶栏的 `手动 | 专家 | 学徒 | 审定` 只换界面，不换数据：几种模式调的是同一批动作（`js/state/`），步骤、暂存、导出都是同一份。模式记在 `localStorage`（`skillparse_mode`），地址里的 `?mode=expert` 也行。非手动模式下四栏隐藏（CSS，`body[data-mode]`），`#focus` 里画各自的界面；手动模式的代码和键盘操作不变。

**专家（`modes/expert/`）**

1. 文档还没有任何图时，中间是一个按钮「▶ 生成整篇」，点了才开始 `generateDocument()`：整篇一次调用写完（不再分 3 句、10 句）；回答没写全（漏了句子，或某句载不进去）就从缺的那一句起接着问，连续两次一句都没多出来才停下，出错的原因另存一份在 `localStorage` 的 `skillparse_last_error`。每次调用跑 `user_panel` 的 `umr_generate_doc`（`panel_start(name, i, upto=…)`，输入是这几句的原文和 token、前面**所有**已有图的句子现在的图和文档级标注（`_before`：改过的也算，各放在一个代码块里，没有五句的限制）、以及这套流程 `umr_generate` 的说明 `sentence_skill`）。
2. `distribute_generated(sentences, model)` 把回答按句分到 generate 阶段（载入时前面的句子按现状读，`_as_they_are`：前面某句还有没做完的一步，不妨碍后面的句子有文档级标注；手动加、改文档级关系和恢复暂存时也一样）：每句的 `umr_generate` 步骤直接取这一句的回答，`convert` 检查后照常载入 sentence、document 两个阶段，都算已确认。分之前 `_to_later_sentence` 把涉及两句的文档级关系归到靠后的那一句。某句载不进去就停在那里（后面的句子要读它）。
3. 生成时 `S.generating` 记着进度（在写哪几句、完成了几句、这一次调用开始的时间、查了几次资料、每句大约几秒）；界面每秒更新进度条、已用时间和估计的剩余时间。每句几秒按模型记在 `localStorage`（`skillparse_generate_rate`），每次调用后用实际用时更新，第一次按 20 秒估。
3. 中间栏只看一句：工具调用（`sentence_tools`，折叠着，结果点开才取 `tool_result`；下面是人自己查的表单：`tool_specs()` 列出流程里每个工具一次，`call_tool(name, args)` 不属于任何步骤、什么都不存，结果只留在页面的 `ui.asked` 里）、UMR 文本（句级图，后面是文件里那样写的情态标注：`documentLines(g, ['modal'], 预览的 doc_lines)`，`components/relations.js`；预览时提议改动的时间、共指关系也留着）、`graphPanel`（默认折叠；点节点 = 把它填进对话框）、情态关系（`relationsBlock(g, { groups: ['modal'] })`；时间和共指只在全文视图里）、工具调用（`sentence_tools`，结果点开才取 `tool_result`）。
4. 文档级关系：`graph(i).doc` 的每一条带两端的词（`a_text`、`b_text`）和 `origin`（哪一步的第几条）。有 `origin` 的可以改：`change_doc_relation(i, origin, relation)`（`relation` 为空 = 删）、`add_doc_relation(i, group, source, relation, target)`（两端是变量或常量，`doc_nodes(i)` 给出可选的节点和它们的词）；都是改那一步的输出（`set_output`）。由事件的 modstr 写出的那条（`(author :<强度> <事件>)`）没有 `origin`：它在关系列表里同样有下拉框和删除键，改的是这个事件的 `modstr` 属性（`apply_changes` 的 `set_attribute`，`value` 为空 = 删），文档级那一行跟着重写。模型（或谁）用 `set_doc_relation` / `delete_doc_relation` / `add_doc_relation` 来改这样一条时，bridge 也把它当成这个属性的改动（`changes.py` 的 `_modstr_change`）；`global_change`、`local_change` 的 skill.md 写明了情态强度就是 `modstr` 属性。
5. 右边的助手只有一个，总是 `global_change`（`scope: document`，emit：`answer`、`changes`、`summary`、`notes`）：提问和讨论只答 `answer`，要改图才有 `changes`，要记的疑问放 `notes`（`{sentence, about, note}`，页面存在 `skillparse_notes`，`notes.js`，可导出 .md）。页面把这次对话前面的话作为 `history` 传进去（`given`）。中间选中一段（句子、UMR、关系）时弹出评论框（`commentOn`），评论前面加一行 `Selected in sentence N (text, tokens a-b): …`，走同一个 `send`。输入是每一句的原文、token、图和对齐，加上人正在看的句号（`index`）；skill.md 里写明评论只说这一句时只改这一句、说全文时各句都改。每条改动带 `sentence`，先 `preview_changes` 画在那一句上，点改动上的句号跳过去看。应用时按句调 `apply_changes(i, changes, name)`。输入里每句还带着它的文档级标注；改动除了改句子图的那几种，还有三种改文档级关系的（`add_doc_relation`、`delete_doc_relation`、`set_doc_relation`：`group`、`source`、`relation`、`target`，两端可以是任何句子的变量或常量），不经过 `apply_change` 规则，由桥接直接做（`_doc_change`），跨句的记到靠后的那一句。
5. 图上直接改（`graph-view.js` 的 `onConcept`、`onEdge`）：点概念 = `rename_node`，点对着的字 = `set_span`（`3-4`，超出句子会被拒绝），点属性的值 = `set_attribute`（清空 = 删），点关系标签 = `delete_relation` + `add_relation`，也走 `apply_changes`，所以步骤重拆、文档级关系跟着走都和对话改图一样。
   UMR 文本里也一样（`modes/expert/edit.js` 的 `editableUmr`）：把 `g.penman` 扫一遍，概念、关系标签、属性的值各包成可点的 span，走同一个 `changeGraph`。点概念时小框里写它的对齐和对应的字，并在上面的句子里标出来（`lightWords`）；这里只发 `rename_node`，不改对齐。对齐如果是按概念自动补的（`n.auto`），改名前先发一条 `set_span` 把它写实，否则概念一改它就没了（`renamed()`）；图上原样确认一个自动补的对齐也会写实。
6. 「值得先看的地方」（`sentence_flags(i)`，列表里的数量是 `flag_counts()`）：整篇生成时模型在每句的 `doubts` 里写下最没把握的地方（`{var, note}`，存在那一句 generate 阶段的 `umr_generate` 步骤上）；另外按规则查：PropBank 里没有的义项（`no-frame`）、框架里没有的编号角色（`role`）、没有 aspect 的事件、没有时间关系的事件、没对着任何字的节点、还没展开的占位，以及转换和载入时报的问题。都是按现在的图现算的，改好了就消失。
6. 「重新生成这句」= 这一句 generate 阶段的 `umr_generate` 步骤带提示重跑、`convert`、确认（`regenerateSentence`）。「确认，下一句」只是翻到下一句并记下看过（`skillparse_reviewed`）。
7. 全文视图（`document.js`，`ui.view === 'document'`）：上面是全文（`sentenceLine`：每句一行，token 各一个 span，`data-s` 是句号、`data-k` 是 token 号），下面是 `documentRelations(graphs)`（`components/relations.js`）：每一句 `graph(i).doc` 里 temporal 和 coref 两组的关系合在一起，改标签和删除同单句一样；新关系的两端可以是全文任何节点，`add_doc_relation` 的 `i` 取两端里靠后的那一句（它的文档步骤才能指前面句子的节点）。加关系的表单开着时，点文章里的词把那个词上的节点交给正在选的一端（`offer`）。句子都在上面一块（`.fx-article`）；下面 temporal 和 coref 各一个自己滚动的窗口（`documentRelations` 的 `.fx-rel-rows`，行上有 `data-s`）；最下面折叠着每句的 `editableUmr` 和 modal 关系（`.fx-doc-umr`，`ui.open.docUmr`，打开时才生成）。窗口联动在 `document.js`：文章滚动时（`follow`）下面每个窗口滚到 `data-s` 不小于文章顶上那一句的第一行；鼠标指着关系的一端（`.fx-end[data-var]`）时文章滚到那一端的句子；`quiet` / `moved` 两个时间戳防止互相触发。词后面的变量名是 `data-vars`（CSS `::after`，`ui.open.vars`）。顶上是 `toolsBlock`。点词或变量走 `markSame(v)`：`#focus` 里所有 `[data-var=v]` 加 `.same`。标词都走 `edit.js` 的 `light([{s, lo, hi}])`：关系行、UMR 里的概念和变量标文章里的词；文章里的词反过来标它参与的关系行。

**学徒（`modes/apprentice/`）**

只用 sentence、document 两个阶段。两栏：左边是这一句的图（`graphPanel`，或 UMR 文本 `graph(i).penman`；点节点 = 选写它的那一步），右边上面是切分大纲（`outline()`：每一块一行，放在它分出来的那一块下面；一块在底下是两步，`sent_type` 判类型、对应的 skill 写图，这里合成一行），下面是选中的那一步。刚跑完、等着确认的那一步（`episode.awaiting[0]`）会自动选中，之后点哪一步就看哪一步；任何跑过的一步都能「我来改」、加提示重跑（做完的句子、载入的文件也一样）。那一步显示：这一块原文（`input.span` 标出来）、这一步在决定什么（每个 skill 一段讲解）、skill 的全文（点开才取）、回答（Penman）、Jev 被问了什么、查了什么、交给下一步什么；下面是这一句到这一步为止的图。主按钮和回车做同一件事：没开始 → `runNext()`；等确认 → `confirmAndNext()`；这一句做完 → 下一句；最后一句做完 → 进文档级。「我来改」是 `saveOutput`，Tab 是带提示 `runNode`。

**一个概念对着几个 token**：节点的对齐本来就是一段（`[首, 尾]`）。`apply_change` 有两个改动专门管这件事：`set_span`（改一个节点对着的字）和 `merge_nodes`（`var` 并进 `into`：边和属性都归 `into`，对齐取两者的并集，可以同时给新概念）。乌兹别克语的轻动词结构（名词 + `qil-` / `et-` / `ber-` / `ol-` / `bo'l-`）在 `uz/predicate`、`uz/umr_generate` 里规定写成一个节点，概念是整个复合词的词干形式，用连字符连起来（`sovg'a-qil`、`qaror-qabul-qil`），对齐盖住全部的词。

**审定（`modes/moderate/`，`services/github.js`，`components/github-ui.js`，`bridge/iaa.py`）**

多人标注同一个文件，审定全程用 git。浏览器直接调 `api.github.com`，token 和别的 key 一起存在 `localStorage`（`annotator_secrets.github`），不经过任何服务器。

0. **审定人找标注**：填仓库，可选文件名关键词。`annotationGroups(repo, keyword)` 按被标注的**文件**分组，不管在哪个分支：打开的 pull request（本工具开的看正文里的标记；手工开的看它改了哪些 `.umr`；用它的目标分支命名，目标是默认分支时用提交者的名字），加上各分支（最多 40 个，不含默认分支、`annotate/`、`adjudicate/`）上和默认分支不一样的 `.umr`。界面按文件列出，每份一个勾；合并总是进默认分支。同一个人往不同分支提交时，各用各的头分支（`annotate/<login>/<目标分支>/<文件>`）。
1. **标注者**（`components/github-ui.js`）：`openFromGitHub()` 列出仓库某分支上的 `.txt` / `.umr`（git trees），取下来 `importDocument()`，并记下它的来源（`docSource(id)`：`{owner, repo, base, path}`，存在 `skillparse_github_docs`）。`submitAnnotation(src, text)`：有写权限就在原仓库、否则先 fork，在分支 `annotate/<login>/<文件>` 上写 `umrPath(path)`（`a.txt` → `a.umr`），向 `base` 开 pull request；这个分支已有打开的 pull request 时只更新文件。pull request 正文里带一行 `<!-- skillparse-annotation path="…" -->`，审定人靠它找（手工开的 pull request 按它改动的文件找）。
2. **比较**（`bridge/iaa.py`，`Session.iaa_open(annotations)`）：用 AnCast++（`vendor/ancast-0.1.1`，MIT，原样打包；它要 numpy，页面第一次比较前用 `loadPackages(['numpy'])` 让 Pyodide 取）。每两位标注者建一个 `DocumentMatch`（默认参数），每一句建 AnCast 的 `Sentence` 和 `MatchResolution`（锚定相似的概念、沿邻居传播来配对节点），和 `ancast -s doc` 走同样的步骤，所以数值一样：句级（带标签关系的 F，微平均）、modal、temporal、coref（后两项按闭包）和综合 F；每句另有它自己的 `lbd_fscore`。不用爬山的 Smatch。由它的节点配对（`match_list01`）得到**差别清单**（`Pair.differences`：只有一边有的节点、概念不同、属性不同、关系标签不同、对齐不同、只有一边有的关系、文档级关系只有一边有或标签不同）和「把 B 的变量改成 A 的名字」的文本（`Pair.renamed`，并排对照用）。文档级关系的两端按全文的配对换成同一套名字再比。
3. **合并版本是新的一份，一篇普通文档**（`<文件>.moderated`），不以哪一份标注为蓝本，界面上也没有蓝本可选。图不能留空，所以还没定的地方暂时按第一份标注的写法（这一句的 seed，`state.js` 的 `seedOf`），页面把这些地方标成「还没定」。放进去的办法：每一句 `iaa_take(i, name, chosen, keep)`，那位标注者这一句的图、对齐、文档级标注经 `distribute_generated(..., any_order=True)` 放进 generate 阶段，照常转换成两个阶段的步骤。`chosen` 是其余各句取自谁：这一句的文档级关系里指向别句节点的变量按配对换成那一句所取标注里的变量，对不上的不带过来。session 里 `taken[i] = {from, agreed, mark, edited}` 记着每句的 seed。「这一句重新来」= 再 `iaa_take` 一次并清掉这一句的决定（`work.js` 的 `restart`，有决定时先问）。
   **各份标注和审定版的差别**（`iaa.py` 的 `changes`，`Session.iaa_overview(i, closed, seed)`：每位标注者一份，同一处合成一条带 `who`（谁是另一种写法）和 `same`（谁和现在的版本一样，`place_of` 认同一处），并把所有差别一起 `preview_changes` 成带颜色的行；还没定的地方（不在 `closed` 里、也不是只有 seed 不一样）的标记带 `o`，页面画成橙色）：不是拿两份原文比，而是拿**合并版本现在的这一句**（`_moderated`：`graph(i, auto_align=False)`，自动找到的对齐不算它自己的）和对方的这一句用 AnCast 配对（`pairing`，按句缓存在 `Comparison.kept`），把每处差别写成改蓝本的操作：`rename_node`、`set_attribute`、`set_span`、`delete_relation` / `add_relation`、`delete_node`、对方多出来的一组节点（`add_node` 一串，新节点先叫 `new-<对方的变量>`，再补属性和关系）、文档级的 `add / delete / set_doc_relation`（`(author :<强度> 事件)` 写成 `set_attribute modstr`）。做不了的（根不同、对方的节点在蓝本里没有对应、读不了的图）给 `why`，没有操作。所以接受一条就是 `apply_changes`，接受之后它自然不再是差别；手动改过的句子也按现在的样子比。把对方的全部修改都接受，合并版本这一句就和对方的一样（`test_bridge.py` 的 `Comparison`）。
   每处差别有 `key`（种类 + 新的一份里的变量 + 两边各是什么）：选了现在暂时的那种写法（不用改图）记 `closed[i][key] = 'refused'`，「用自己的话」应用后记 `'own'`。审定人自己的改动（用自己的话，或到专家模式手动改）新造成的差别也记成 `'own'`：`known[i]` 记着上次看这一句时有哪些 key 和这一句的文本，文本变了而又不是因为接受了对方的修改，新出现的 key 就是审定人自己定的（`iaa_keys`）。`iaa_pending(bases, closed)` 数每句还剩几处，全是 0 才能合并。
   **一句的界面**（`sentence.js`）分上下两块，各自滚动（`.md-upper` / `.md-lower`）：上面是句子和几个图（新的一份、每位标注者一栏，每栏自己滚动），下面是要定的地方。这里只有句级图；文档级标注（时间、共指、情态）不在一句里显示，只说还有几处没定，到全文里定。
   **谁的写法**：每位标注者有一个编号和一种颜色（`numOf`，CSS `--who-1` … `--who-6`），栏头、图里、按钮上都用同一套。图里还没定的地方橙底，每种写法都写出来，用那位标注者的颜色，后面的上标数字是谁这样标（两位一样就是 `¹³`）。这靠 `iaa_overview` 给图里每个带标记的片段加的 `i`（它属于 `items` 里的哪处差别：每处差别单独预览一次，对上标记）；`items` 里每处差别有 `place`（`iaa.place_of`），同一处的几种写法是一张卡（`byPlace`、`placeCard`）。
   **选择**：卡片上每种写法一个大按钮，写的就是那种写法本身（`.md-pick`，鼠标划过变色），加「用自己的话」。点一个就定了这一处：`settle` 记下 `settled[i][place]`，三位以上时剩下的那种写法不再问（`closeSettled`）；撤回时一起清掉。
   **高度和对应的卡片**：上下两块之间的横条可以拖（`divider`，比例记在 `ui.split` 和 localStorage `skillparse_md_split`，双击还原）。指着新的一份里还没定的地方（`.ad-open[data-place]`），下面那一处的卡片滚到看得见的地方并标出来。图只画句级的差别：`iaa_overview` 的 `lines` 只用非文档级的差别来预览，否则情态强度的差别（它是靠事件的 `:modstr` 写进文档级的）会在图里冒出一行谁也没写过的 `:modstr`。
   **用哪个模型**：审定的几个模型技能（`adjudicate`、复查、讲差别、用自己的话）在 registry 里都是 `role: generate`；顶栏的模型菜单在审定模式和专家模式下选的就是这个角色（`app.js` `pickRole`）。以前审定模式下菜单改的是 `haiku` 角色，所以选了也不起作用，一直是默认的 GPT-6.1 Sol。
   **节点没了**：一次改动删掉（或并掉）一个节点时，引用它的文档级关系跟着删，`apply_changes` 的 `doc_followed.lost` 列出每一条（两端用变量名），页面在 `applyPanel` 里提示出来，专家模式和审定都走这里。
   **模型的理由**：模型定过的地方，理由直接写在那一处的卡片上（`modelWhy`；`adjudicate.js` 按差别的 key 记在 `reasons[i]`，一处的每个 key 都记），句子里、全文里、「没有用某位的写法」的列表里都一样；决定表还在。
   **对应的节点**：指着任何一个图里的节点（或它所在的行），其余各图里同一个节点的行都会亮并滚到看得见的地方（`showSame`；标注者的图里配上对的节点用的是新的一份的变量名），句子里它的词也亮（`refVars`、`lightVars`）。指着下面的一张卡也一样。
   **全文 · 文档级**（左栏的按钮，`ui.view === 'document'`，`document.js`）：上面是整篇原文（`articleView`，和专家模式的全文是同一个组件），下面时间、共指、情态各一栏，按句子的顺序列出新的一份里所有的文档级关系，每一端是变量加它的词。各份标注都一样的是普通的一行；有差别的地方（每句 `iaa_overview` 里 `document` / `document-label` 的差别）就地显示每种写法的按钮（`sentence.js` 的 `placeCard`），文档级的差别只在这里定。指着关系或变量，原文里的词亮并滚到看得见的地方；指着原文的词，它所在的关系亮；原文滚动，下面三栏跟到那一句。
4. **模型的看法**：`user_panel` 的 `compare_annotations`（`panel_start(name, i, pair=[a, b])`，输入里的 `annotations`、`differences` 来自 `iaa.CURRENT.prompt`），回答 `differences`（每处 `{about, a, b, prefer: A | B | either | neither, why}`）和 `summary`。只显示，不改任何东西。
5. **手动改**：切到专家模式改这一句。审定界面记着每句放进来时的文本（`taken[i].mark`），再看到时不一样了就标成「之后改过」；这时新出现的差别算审定人自己定的（见 3）。「用自己的话」走专家模式对话的同一个 `global_change`：评论里先写明是哪一处、每种写法是谁的，再接审定人的话。
   **模型审定**（`modes/moderate/adjudicate.js`，流程图和每一步的细节在 `docs/ADJUDICATION.md`）：`iaa_questions(i, stage, base, closed)` 把这一句某个阶段（`Comparison.STAGES`：concept / nodes / attributes / relations / document）还没定的差别编成问题，值相同的标注者合成一个选项，现在版本的写法也写着是谁的（`same`；没有标注者这样写时才叫 `current`），给模型的是正在做的新的一份和每位标注者自己的标注；`user_panel.adjudicate` 每个阶段问一次（`panel_start(..., given={stage, candidates, questions})`），答 `decisions`（每处标注者名字 / `current` / `neither`）。选的写法和现在版本不一样就 `apply_changes`，一样就记 `closed[i][key] = 'model'`，`neither` 留给人并把模型的话记在 `notes`。每个决定进 `log[i]`。最后 `user_panel.adjudicate_review` 读定下来的这一句，最多提三处（`points[i]`），可以多轮。
6. **合并**（`mergeModerated`）：新分支 `adjudicate/<文件>-<时间>` 写入导出的 `.umr`，开 pull request（正文：比较了哪几份、一致性表、哪几句有差别并逐处定过、定为原来暂时写法的和自己定的各几处），squash 合并进 `base`；再给每位标注者的 pull request 留言并关闭。合并不了（分支保护）时 pull request 留着，界面给出链接。
7. `base` 分支仓库里没有时，`ensureBranch(src, base)` 从默认分支建一个（提交、合并前都会先调；没有写权限或仓库是空的就报错说明）。
8. 取下来的标注、每句的决定、模型的看法存在 IndexedDB（`moderation:<文档名>`，见第 10 节）；刷新后 `iaa_open` 重新比较一次，合并版本的步骤照常从暂存恢复。

## 15. 网站更新之后页面起不来（`boot-check.js`）

GitHub Pages 允许浏览器把每个脚本缓存 10 分钟。网站刚更新时刷新，可能新旧脚本混用；一个模块引用了旧模块里还没有的名字，整张模块图就连不上，页面画得出来但什么都不运行。`boot-check.js`（普通脚本，模块起不来它也能跑）在页面加载完之后看 `<body>` 有没有 `booted`：没有，就从 `app.js` 起把所有模块绕过缓存重新取一遍（`fetch(..., {cache: 'reload'})`），再刷新，最多两次。

## 16. 测试

| 命令 | 内容 |
|---|---|
| `npm run check` | Node 单元测试（含 `test/skillparse-penman.test.mjs`、`test/skillparse-json.test.mjs`）、ESLint、TypeScript 检查、Prettier |
| `npm run test:browser -- skillparse-test.js` | 整个流程：启动、确认关卡、提示重跑、Penman、图、修改与 AI 反思、导出、英文流程、Anthropic key、运行动画、刷新后恢复 |
| `npm run test:browser -- boot-recover-test.js` | 浏览器手里还是旧脚本时（新旧混用，模块图连不上），页面自己把脚本重新取一遍再刷新，然后正常启动 |
| `npm run test:browser -- modes-test.js` | 专家模式（自动整篇生成、关系归到靠后的句子、按词显示和修改文档级关系、改本句、改全文并跳转、重新生成、下一句）和学徒模式（一步一步、讲解、手改、提示重跑、换句、进文档级） |
| `npm run test:browser -- github-test.js` | GitHub 流程（GitHub 是脚本里的替身）：填 token、打开仓库里的文件、提交成 pull request（有写权限直接开分支，没有就 fork；再提交是更新）；审定模式找到两份标注、用 AnCast++ 算一致性、一致的句子直接采用、有差别的并排显示并列出差别、模型讲差别；取某一份、换另一份、到专家模式手改；合并进主分支并关闭各自的 pull request；刷新后进度还在 |
| `npm run test:browser -- skillparse-fullrun-test.js` | 导入、所有句子逐步跑完两个阶段、导出、文本导入、载入已有标注（按词转按字、重跑载入的步骤、按字文件原样载入）、刷新后文档还在 |

浏览器测试里的模型都是 `docs/verification/_skillparse-mocks.js` 里的替身，不需要 key。Pyodide 仍要从 CDN 下载。
