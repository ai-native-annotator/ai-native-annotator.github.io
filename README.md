# SkillParse Workbench · SkillParse 标注工作台

Annotate UMR one step at a time in the browser: every step is one **skill** of a SkillParseUMR
registry, a file you can read, edit and argue with; a person confirms, corrects or re-runs each step,
and a correction can be turned into a change of the skill. Static site: no backend, no build step,
no account. Your model keys stay in your browser.

→ **[ai-native-annotator.github.io](https://ai-native-annotator.github.io/)**

## Run it locally

```bash
npm run serve     # then open http://localhost:8899/
```

**Do not double-click `index.html`.** The code is ES modules, and over `file://` the browser
refuses to load anything under `js/`. The page still draws, with a red banner saying it did not
start.

Use the bundled `serve.py` rather than `python3 -m http.server`: it disables caching. `http.server`
answers `304 Not Modified` per file, so after a `git pull` a new module can run against an old one,
and one module importing a name its neighbour does not export yet fails the **whole module graph**.

## Development checks

The deployed site has no build step. Node is used only for development checks:

```bash
npm install
python3 -m pip install pyyaml numpy   # what the page's Python needs when its tests run it outside the browser
npm run check                 # Node and Python tests, lint, type-check, formatting
npx playwright install chromium
npm run test:browser          # starts the local server and runs the browser verification
npm run lists                 # after adding, moving or deleting a file under js/ or data/skillparse/
```

`npm test` checks the structure as well as the behaviour: every imported name exists, the folders
of `js/` keep to their layers, Chinese and English have the same strings, the page calls only
Python methods the bridge lists, and the two generated lists (`data/skillparse/MANIFEST.json`, the
modules in `index.html`) are current. The page's Python has its own tests (`test/python/`), run
without a browser or a model.

Run one browser check with `npm run test:browser -- skillparse-test.js`, and a few steps against
the real models with `OPENROUTER_KEY=… npm run test:live` (it costs a few cents). The page loads Pyodide
from a CDN, so the browser checks need the network for that; every model is a stand-in. See
[`docs/verification/`](docs/verification/).

## What it does

The page runs a **SkillParseUMR registry the way `src/runner.py` runs it**, in the browser:
the Python files run in Pyodide in a Web Worker (`data/skillparse/`, `js/`). Only
`sent_type` is `kind: jev` (rules list the options, **Jev** answers the closed questions, from
decision-orchestration V12); every other model skill (`discourse`, `predicate`, `np_phrase`,
`special_entity`, `document`) is `kind: agent`: its `skill.md` is the prompt and **Haiku** answers,
with the skill's tools (`propbank_lookup`, and the site's `search_annotations` over gold UMR data,
`search_guidelines` over the UMR guidelines), as `src/skill_callable.py` does. The
Chinese prompts are decision-orchestration's `umr-zh-frag` R42, the English ones the `umr-tree` seed.
Jev goes through OpenRouter; Haiku through the OpenRouter key or straight to the Anthropic API with an Anthropic key, as chosen in ⚙. The layout follows the registry:

| Pane          | What it holds                                                                                                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Context**   | the stages (generate, sentence, document), each stage's `for_each` items to pick from, and its context windows: one sentence, the five before it, or any `range`                                   |
| **Skills**    | every skill, its kind (jev / rule), what the dispatcher starts after it, and its files (`.py`, `prompts.yaml`) to edit                                                                             |
| **Generated** | top: the sentence's graph, drawn (click a box to reach the step that wrote it), and the selected step's output (as Penman and JSON), input, questions and answers; bottom: the steps, click to run |
| **AI**        | reflection on the selected step                                                                                                                                                                    |

**Import, annotate, export.** Import takes a `.txt` (one sentence per line, or split into
sentences), a `.umr` file to annotate again (only its sentences are kept, its annotation is
dropped), or a `.umr` file whose annotation is **loaded**: it becomes the steps the procedure
would have made, so every step can be run again; word alignments are converted to characters, and
a file aligned by characters is loaded as it is. Annotation goes one step at a time. A finished step gets one of three answers: **correct**
(confirm it), **re-run with a hint** (the hint is written after the step's input as
`human提示：…`, or put in the state Jev sees for sent_type, and stays with the step), or **edit
directly**. Only then can its sentence run the next step; nothing runs a sentence to the end by
itself. **All sentences: next step** runs the next step of every sentence of
the stage side by side, leaving alone any sentence whose step is not confirmed. There are three stages,
generate (optional), sentence and document: re-entrancy has no stage of its own; when the `.umr` is written, nodes with
the same span and the same concept are one node, and a participant written outside a piece is the
node it names.
While a model answers a step, the step is shown at work (its row spins, its sentence pulses, the
output pane says who is answering and for how long). A step's output is
shown as Penman, relations and concepts only, with `<node: …>` for a part a later step builds and
`<outside: …>` for a participant written outside the piece. **Export .umr** writes the file,
alignments counted in characters for Chinese and filled in where the output left `0-0`.

Progress is kept in the browser (IndexedDB) after every change: each step with its output,
confirmation, hint and model record, and the documents imported. Opening a document with kept work
asks whether to go on from it. Nothing is uploaded; another browser or cleared site data starts
empty. The Python runs in the page too (Pyodide, in a Web Worker); there is no server.

How the page calls everything, from a button to the Python bridge and the model services, is
written up in **[`docs/SKILLPARSE.md`](docs/SKILLPARSE.md)**.

Every step can be corrected, and a correction is a skill change in one of three ways: **(1)** edit
the skill file yourself; **(2)** correct the step's output — the AI compares it with the machine's
and proposes the skill edit that would have produced it; **(3)** say what is wrong and let the AI
edit the skill. Edits are versioned in the browser and the step can be re-run to check them.
Export writes the `.umr` file, with alignments left at `0-0` filled in from the words.

The feature list people see in the page (the **?** button) is
[`data/skillparse/FEATURES.en.md`](data/skillparse/FEATURES.en.md) ·
[`FEATURES.zh.md`](data/skillparse/FEATURES.zh.md).

**Three ways to work** (the toolbar's Raw | Expert | Apprentice | Adjudicate; views of the same steps,
switched at any time). _Expert_: the whole document is generated, then corrected one sentence at
a time, with the document-level relations written in words and a chat that changes this sentence
or the whole document. _Apprentice_: one step at a time, each explained. _Raw_: the four panes
above.

**Several annotators, adjudicated with git** (GitHub ▾ and the Adjudicate mode; a GitHub token in
Settings, kept in this browser). An annotator opens a `.txt` or `.umr` file of a repository,
annotates it, and submits it as a pull request from a branch of their own (a fork without write
access). The adjudicator's page takes two or more annotations of a file (the pull requests and
branches of a repository, or `.umr` files of this computer), computes how much they agree (AnCast++:
sentence graphs, modality, temporal relations, coreference), and finds every point where they
differ. A strong model decides point by point whose reading prevails, and why; its decisions go
straight into a suggested annotation shown beside each annotator's own in columns, every point
coloured by the way it was settled (majority, minority, picked, either, rewritten, by hand, open).
The adjudicator changes anything, by hand or in the chat, exactly as in the Expert mode, and the
result is merged into the base branch like a branch of its own, through a pull request that records
the comparison and the decisions.

## Keys and privacy

There is no server in this project. Model keys (OpenRouter, Anthropic, OpenAI, TypeSafe) live in
`localStorage` only, and the browser calls the service you picked directly. Annotation work is
kept in IndexedDB in the same browser.

## Layout

```
index.html  css/skillparse.css  serve.py
js/                the page, in layers: each folder imports only from the ones listed before it
  infra/             the Python worker, browser storage, DOM and diff helpers
  i18n/              the page's strings, Chinese and English
  services/          model calls (Anthropic, OpenAI, OpenRouter, Jev), GitHub, the edited skill files
  state/             the open document, running steps, the mode
  components/        what every mode shows: the graph, relations, dialogs, the timer
  modes/             raw (the four panes), expert, apprentice, moderate (the Adjudicate mode)
  app.js             wires the toolbar and starts the page
data/skillparse/   what the Python runs — see its README
  bridge/            the page's own Python, one module per job: runs a registry one step at a time,
                     assembles graphs, applies changes, loads .umr files
  skills/            every skill: <lang>/ is a procedure (registry.yaml and its skills), shared/ what
                     several procedures use, tools/ the tools any skill may call
  engine/            the registry parser and the UMR input and output handlers
  MANIFEST.json      which file holds each path of the Python file system (scripts/build_manifest.py)
  resources/         gold annotations, UMR guidelines, PropBank: fetched when a tool first needs them
  docs/              sample documents
docs/SKILLPARSE.md   how the page calls everything (中文)
docs/verification/   Playwright checks
scripts/  test/      manifest, module-list and resource builders, export comparison, deploy check,
                     test runners; Node tests, and Python tests of the bridge (test/python/)
```

## Deploying

`.github/workflows/pages.yml` publishes the repository root from the default branch.

- **Keep `.nojekyll`.** While Pages deploys _from a branch_, GitHub runs Jekyll over the
  repository, and Jekyll silently drops every path whose name starts with `_`. The site has no such
  path now; the file keeps one added later from disappearing on the host only.
- **Check the deploy, not just the checkout.** Everything else here runs against `serve.py`, which
  serves the working tree exactly as it is; a host does not have to.

```bash
npm run check:deploy      # fetches every file the live page reaches for and reports what is missing
```

---

## 中文说明

在浏览器里一步一步标注 UMR：每一步是 SkillParseUMR registry 里的一个 **skill**，一个可以读、可以改的文件；
每一步由人确认、修改或带提示重跑，修改还能变成对 skill 的修改。纯静态站点，无后端、无构建步骤，模型 key
只存在你自己的浏览器里。

**本地运行**：`npm run serve`，然后打开 `http://localhost:8899/`。不要双击 `index.html`（`file://` 下
ES module 不加载，页面顶部会有红色横幅）；请用仓库自带的 `serve.py`（禁用缓存），不要用
`python3 -m http.server`。

**它做什么**：严格按 SkillParseUMR 的
Runner（`src/runner.py`、`src/skill_callable.py`）在浏览器里跑一个 registry（Pyodide，Python 文件不改）：
只有 sent_type 是 `kind: jev`（规则列选项，Jev 回答封闭问题，来自决策编排 V12）；其余调模型的 skill
（discourse、predicate、np_phrase、special_entity、document）都是 `kind: agent`：skill.md 就是提示词，
直接交给 Haiku，带 skill 的工具（propbank_lookup；本站的 search_annotations 搜金标数据，search_guidelines 搜 UMR 指南）。中文提示词是决策编排的 umr-zh-frag R42，
英文是 umr-tree 种子。界面按 registry
排：左边是上下文（选阶段：generate、sentence 或 document；选每个阶段的 for_each 项、调上下文窗口：一句话还是前五句），然后是
skill 栏，中间上面是生成内容（画出来的图；点图里的框跳到写它的那一步）、下面是点击运行的步骤，右边是 AI。每一步都能改，改法三种：(1) 直接改 skill；
(2) 改生成内容，AI 自动找 skill 的问题；(3) 告诉 AI 哪里错了，由机器改。导出 `.umr` 时自动补齐 alignment。
导入可选格式：`.txt`（每行一句，或自动分句）；`.umr` 文件重新标注（只抽出原文，忽略原来的标注）；或载入
`.umr` 文件已有的标注：拆成流程本来会走的步骤，每一步都能重跑；按词对齐的转成按字对齐，按字对齐的照原样载入。
标注一步一步来：每一步跑完有三个选择：正确（确认）；加提示重跑（在输入后面加上「human提示：…」，
sent_type 则放进 Jev 看到的 state，以后重跑这一步也带着）；直接修改。之后这一句才能跑下一步，没有「运行到底」；
「所有句子：下一步」让这个阶段的每一句各跑一步（句子之间同时跑），还没确认的句子不动。共三个阶段：generate（可选）、sentence 和
document；重入没有单独的阶段，写 .umr 时自动合并：span 和概念都一样的节点是同一个，片段外的参与者接到它指的那个节点上。
模型运行时有动画：步骤树里那一步在转、左边那句在闪、输出栏显示谁在回答、已经多少秒。每一步的输出用
Penman 显示，只看关系和内容：要由下一步展开的部分写成 `<node: …>`，片段外的参与者写成 `<outside: …>`。
「导出 .umr」直接产出文件。标注进度每改一次就自动暂存在这个浏览器里（IndexedDB，不上传）：每一步的输出、确认、
提示、模型记录，以及导入的文档；再打开同一篇文档时会问要不要接着上次继续。Python 也在网页里运行（Pyodide），
没有服务器。

网页每一层怎么调用（按钮 → 浏览器里的 Python → 模型服务 → .umr），详见
**[`docs/SKILLPARSE.md`](docs/SKILLPARSE.md)**。

**三种做法**（顶栏：Raw | 专家 | 学徒 | 审定，是同一份标注的三种界面，随时切换）：专家模式整篇自动生成，
再一句一句改，文档级关系用词显示，右边的对话可以改本句或改全文；学徒模式一次只看一步，每步有讲解；
Raw 模式就是上面说的四栏。

**多人标注，用 git 审定**（顶栏的 GitHub ▾ 和「审定」模式；GitHub token 在设置里填，只存本机）：标注者打开仓库里的
`.txt` 或 `.umr` 文件，标完提交成自己分支上的 pull request（没有写权限就从 fork 开）。审定人的页面取同一个文件的两份以上
标注（仓库里的 pull request 和分支，或本机的 `.umr` 文件），用 AnCast++ 算一致性（句级图、情态、时间、共指），找出每一处
分歧点；由一个强模型逐点判断以谁的为准并说明理由，结果直接写进「建议标注」，和每位标注者的标注并排分栏显示，每个分歧点
按合并方式着色（从多数、从少数、择一、两可、另拟、人工改定、待定）。审定人随时改任何一处（手动或对话，和专家模式一样），
最后像一个新分支一样，通过一个记录了比较和决定的 pull request 合并进主分支。

**Key 存在哪**：只存本机 `localStorage`，浏览器直连模型服务（OpenRouter、Anthropic、OpenAI、TypeSafe），
不经过任何服务器（本项目也没有服务器）。标注进度存在同一个浏览器的 IndexedDB 里。

验收脚本在 **[`docs/verification/`](docs/verification/)**。
